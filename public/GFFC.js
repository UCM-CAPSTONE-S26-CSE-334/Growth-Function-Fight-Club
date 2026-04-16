import {
    HIDDEN_N, growthFormulas, characterClasses,
    getStatValue, simulateBattleAtN, simulateBattleFinal,
    calculateWinnings, checkGameEnd, isValidBet
} from './gameLogic.js';

let playerCurrency = 500;
let battleCount = 0;
let currentBattle = null;
let isSimulating = false;

const SIM_STEPS = 160;
const STEP_DELAY_MS = 40;

const formulaDisplayMap = {
    "n": "\\(n\\)",
    "2n": "\\(2n\\)",
    "3n": "\\(3n\\)",
    "n^2": "\\(n^2\\)",
    "2n^2": "\\(2n^2\\)",
    "n^3": "\\(n^3\\)",
    "0.5n^2": "\\(0.5\\,n^2\\)",
    "sqrt(n)": "\\(\\sqrt{n}\\)",
    "log(n)": "\\(\\log n\\)",
    "n log(n)": "\\(n\\log n\\)",
    "1000": "\\(1000\\)",
    "500": "\\(500\\)",
    "2000": "\\(2000\\)",
    "1/n": "\\(1/n\\)",
    "1/sqrt(n)": "\\(1/\\sqrt{n}\\)",
    "1/log(n)": "\\(1/\\log n\\)",
    "500 + n^2": "\\(500 + n^2\\)",
    "500 + n^3": "\\(500 + n^3\\)",
    "1000 + n": "\\(1000 + n\\)",
    "1000 + 2n": "\\(1000 + 2n\\)",
    "0.1n^3": "\\(0.1\\,n^3\\)",
    "0.01n^3": "\\(0.01\\,n^3\\)",
    "2^((log2 n))": "\\(2^{\\log_2 n}\\)",
    "2^(log2 n * 1.2)": "\\(2^{1.2\\,\\log_2 n}\\)",
    "n^2.5": "\\(n^{2.5}\\)"
};

function randomFormula() {
    return growthFormulas[Math.floor(Math.random() * growthFormulas.length)];
}
function randomClass() {
    return characterClasses[Math.floor(Math.random() * characterClasses.length)];
}
function getModelImageForClass(className) {
    const map = {
        "Warrior": "imgs/warriorClass.png", "Mage": "imgs/mageClass.png",
        "Rogue": "imgs/rogueClass.png", "Paladin": "imgs/paladinClass.png",
        "Archer": "imgs/archerClass.png", "Necromancer": "imgs/necromancerClass.png",
        "Monk": "imgs/monkClass.png", "Berserker": "imgs/berserkerClass.png",
        "Ranger": "imgs/rangerClass.png", "Assassin": "imgs/assassinClass.png"
    };
    return map[className] || "imgs/warriorClass.png";
}

function generateBattle() {
    battleCount++;
    const n = HIDDEN_N;
    const leftClass = randomClass();
    const rightClass = randomClass();
    const hf1 = randomFormula(), af1 = randomFormula();
    const hf2 = randomFormula(), af2 = randomFormula();
    return {
        left: {
            health: getStatValue(hf1, n), attack: getStatValue(af1, n),
            healthFormula: hf1, attackFormula: af1,
            className: leftClass.name, initial: leftClass.initial, color: leftClass.color
        },
        right: {
            health: getStatValue(hf2, n), attack: getStatValue(af2, n),
            healthFormula: hf2, attackFormula: af2,
            className: rightClass.name, initial: rightClass.initial, color: rightClass.color
        },
        battleNumber: battleCount
    };
}

let graphData = { nValues: [], leftHealth: [], rightHealth: [], leftAttack: [], rightAttack: [] };

function drawGraph() {
    const canvas = document.getElementById('graphCanvas');
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (graphData.nValues.length === 0) {
        ctx.fillStyle = "#444";
        ctx.font = "11px Rajdhani, sans-serif";
        ctx.fillText("Awaiting battle simulation...", 14, h / 2);
        return;
    }
    const padding = 28;
    const innerW = w - 2 * padding, innerH = h - 2 * padding;
    const maxVal = Math.max(...graphData.leftHealth, ...graphData.rightHealth, ...graphData.leftAttack, ...graphData.rightAttack, 1);
    const maxN = graphData.nValues[graphData.nValues.length - 1] || 1;
    const xForIndex = i => padding + (graphData.nValues[i] / maxN) * innerW;
    const yForVal = v => padding + (1 - v / maxVal) * innerH;

    // Grid lines
    ctx.strokeStyle = "rgba(201,168,76,0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
        const y = padding + (i / 4) * innerH;
        ctx.beginPath(); ctx.moveTo(padding, y); ctx.lineTo(padding + innerW, y); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = "rgba(201,168,76,0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padding, padding);
    ctx.lineTo(padding, padding + innerH);
    ctx.lineTo(padding + innerW, padding + innerH);
    ctx.stroke();

    function drawSeries(values, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 4;
        ctx.beginPath();
        for (let i = 0; i < values.length; i++) {
            const x = xForIndex(i), y = yForVal(values[i]);
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    drawSeries(graphData.leftHealth, "#4ecdc4");
    drawSeries(graphData.rightHealth, "#ff6b6b");
    drawSeries(graphData.leftAttack, "#1dd1a1");
    drawSeries(graphData.rightAttack, "#ff9f43");
}

function renderFormulaSpan(spanId, formulaKey) {
    const span = document.getElementById(spanId);
    span.innerHTML = formulaDisplayMap[formulaKey] || formulaKey;
}
function typesetMath() {
    if (window.MathJax && MathJax.typesetPromise) MathJax.typesetPromise();
}

function updateDisplay(battle) {
    const setCharImg = (imgId, modelId, className) => {
        const img = document.getElementById(imgId);
        img.src = getModelImageForClass(className);
        img.alt = className;
        document.getElementById(modelId).style.background = "none";
    };
    setCharImg('char1Img', 'char1Model', battle.left.className);
    setCharImg('char2Img', 'char2Model', battle.right.className);
    document.getElementById('char1Class').textContent = battle.left.className;
    document.getElementById('char2Class').textContent = battle.right.className;

    renderFormulaSpan('health1', battle.left.healthFormula);
    renderFormulaSpan('attack1', battle.left.attackFormula);
    renderFormulaSpan('health2', battle.right.healthFormula);
    renderFormulaSpan('attack2', battle.right.attackFormula);

    ['health1Current', 'attack1Current', 'health2Current', 'attack2Current'].forEach(id => {
        document.getElementById(id).textContent = '—';
    });

    document.getElementById('leftModelOverImg').src = getModelImageForClass(battle.left.className);
    document.getElementById('rightModelOverImg').src = getModelImageForClass(battle.right.className);
    document.getElementById('leftLabel').textContent = `⬅ ${battle.left.className} winning`;
    document.getElementById('rightLabel').textContent = `${battle.right.className} winning ➡`;

    document.getElementById('currency').textContent = playerCurrency.toLocaleString();
    document.getElementById('betAmount').max = playerCurrency;
    document.getElementById('nDisplay').textContent = 'n : 0 / 1,000,000,000';
    document.getElementById('warriorBar').style.width = '50%';
    ['leftHealthNow', 'leftAttackNow', 'rightHealthNow', 'rightAttackNow'].forEach(id => {
        document.getElementById(id).textContent = '—';
    });

    graphData = { nValues: [], leftHealth: [], rightHealth: [], leftAttack: [], rightAttack: [] };
    drawGraph();
    typesetMath();
}

function addBattleResult(result, battleNum, leftClass, rightClass, graphDataUrl,
    leftHealthFormula, leftAttackFormula, rightHealthFormula, rightAttackFormula, userBetSide) {
    const history = document.getElementById('battleHistory');
    const won = result.winner === userBetSide;
    const winnerText = result.winner === 'left'
        ? `🏆 ${leftClass} (Left) wins`
        : `🏆 ${rightClass} (Right) wins`;

    const resultDiv = document.createElement('div');
    resultDiv.className = 'battle-result';
    resultDiv.style.borderLeftColor = won ? 'var(--teal)' : 'var(--blood)';
    resultDiv.innerHTML = `
                <strong>Battle #${battleNum}</strong> &nbsp;·&nbsp;
                ${winnerText}<br>
                <span style="color:var(--text-dim);">
                    Left attacks to slay Right: ${result.warriorAttacksToSlayMage} &nbsp;|&nbsp;
                    Right attacks to slay Left: ${result.mageAttacksToSlayWarrior}
                </span>
            `;

    if (graphDataUrl) {
        const img = document.createElement('img');
        img.src = graphDataUrl;
        img.alt = 'Battle graph';
        resultDiv.appendChild(img);
    }

    const helpContainer = document.createElement('div');
    const helpButton = document.createElement('button');
    helpButton.className = 'why-btn';
    helpButton.textContent = '❓ Why did I win/lose?';

    const helpText = document.createElement('div');
    helpText.className = 'ai-text';
    helpText.style.display = 'none';

    helpButton.addEventListener('click', async () => {
        helpButton.disabled = true;
        helpText.style.display = 'block';
        helpText.textContent = 'Loading explanation...';
        try {
            const params = new URLSearchParams({
                leftHealthFormula, leftAttackFormula,
                rightHealthFormula, rightAttackFormula,
                userBetSide, winner: result.winner
            });
            const response = await fetch(`/AiResponse/?${params.toString()}`);
            const data = await response.json();
            helpText.textContent = data.explanation || 'No explanation returned.';
        } catch (e) {
            helpText.textContent = 'Error getting explanation.';
            helpButton.disabled = false;
        }
    });

    helpContainer.appendChild(helpButton);
    helpContainer.appendChild(helpText);
    resultDiv.appendChild(helpContainer);
    history.insertBefore(resultDiv, history.firstChild);
}

function setButtonsDisabled(disabled) {
    document.getElementById('betWarriorBtn').disabled = disabled;
    document.getElementById('betMageBtn').disabled = disabled;
    document.getElementById('betAmount').disabled = disabled;
}
function setBetMin() { document.getElementById('betAmount').value = 100; }
function setBetMax() { document.getElementById('betAmount').value = playerCurrency; }

async function runSimulation(userBetSide, bet) {
    if (!currentBattle) return;
    isSimulating = true;
    setButtonsDisabled(true);

    try { const f = document.getElementById('fightLoop'); f.currentTime = 0; f.play(); } catch (e) { }
    try { const t = document.getElementById('thinkingLoop'); t.pause(); t.currentTime = 0; } catch (e) { }

    for (let i = 0; i <= SIM_STEPS; i++) {
        const n = Math.floor(i * HIDDEN_N / SIM_STEPS);
        const res = simulateBattleAtN(currentBattle.left, currentBattle.right, n || 1);

        graphData.nValues.push(n);
        graphData.leftHealth.push(res.leftStats.health);
        graphData.rightHealth.push(res.rightStats.health);
        graphData.leftAttack.push(res.leftStats.attack);
        graphData.rightAttack.push(res.rightStats.attack);
        drawGraph();

        document.getElementById('nDisplay').textContent =
            `n : ${n.toLocaleString()} / ${HIDDEN_N.toLocaleString()}`;

        document.getElementById('health1Current').textContent = Math.round(res.leftStats.health).toLocaleString();
        document.getElementById('attack1Current').textContent = Math.round(res.leftStats.attack).toLocaleString();
        document.getElementById('health2Current').textContent = Math.round(res.rightStats.health).toLocaleString();
        document.getElementById('attack2Current').textContent = Math.round(res.rightStats.attack).toLocaleString();
        document.getElementById('leftHealthNow').textContent = Math.round(res.leftStats.health).toLocaleString();
        document.getElementById('leftAttackNow').textContent = Math.round(res.leftStats.attack).toLocaleString();
        document.getElementById('rightHealthNow').textContent = Math.round(res.rightStats.health).toLocaleString();
        document.getElementById('rightAttackNow').textContent = Math.round(res.rightStats.attack).toLocaleString();

        const lp = res.leftStats.health * res.leftStats.attack;
        const rp = res.rightStats.health * res.rightStats.attack;
        const leftShare = lp + rp > 0 ? lp / (lp + rp) : 0.5;
        const pct = 10 + leftShare * 80;
        document.getElementById('warriorBar').style.width = `${pct}%`;
        document.getElementById('leftModelOverBar').style.left = `${pct / 2}%`;
        document.getElementById('rightModelOverBar').style.left = `${100 - pct / 2}%`;

        await new Promise(r => setTimeout(r, STEP_DELAY_MS));
    }

    const finalResult = simulateBattleFinal(currentBattle.left, currentBattle.right);
    try { const f = document.getElementById('fightLoop'); f.pause(); f.currentTime = 0; } catch (e) { }

    const graphDataUrl = document.getElementById('graphCanvas').toDataURL('image/png');
    addBattleResult(finalResult, currentBattle.battleNumber,
        currentBattle.left.className, currentBattle.right.className, graphDataUrl,
        currentBattle.left.healthFormula, currentBattle.left.attackFormula,
        currentBattle.right.healthFormula, currentBattle.right.attackFormula, userBetSide);

    const won = finalResult.winner === userBetSide;
    playerCurrency = calculateWinnings(playerCurrency, bet, won);
    document.getElementById('currency').textContent = playerCurrency.toLocaleString();
    document.getElementById('betAmount').max = playerCurrency;

    try { document.getElementById(won ? 'winSound' : 'loseSound').play(); } catch (e) { }

    const endState = checkGameEnd(playerCurrency);
    if (endState === 'won') {
        document.getElementById('gameScreen').classList.add('hidden');
        document.getElementById('gameWon').classList.remove('hidden');
        try { document.getElementById('gameWinSound').play(); } catch (e) { }
        isSimulating = false; return;
    } else if (endState === 'lost') {
        document.getElementById('gameScreen').classList.add('hidden');
        document.getElementById('gameOver').classList.remove('hidden');
        try { document.getElementById('gameOverSound').play(); } catch (e) { }
        isSimulating = false; return;
    }

    currentBattle = generateBattle();
    updateDisplay(currentBattle);
    isSimulating = false;
    setButtonsDisabled(false);
    try { const t = document.getElementById('thinkingLoop'); t.currentTime = 0; t.play(); } catch (e) { }
}

function gamble(side) {
    if (isSimulating) return;
    const bet = parseInt(document.getElementById('betAmount').value);
    if (!isValidBet(bet, playerCurrency)) { alert('Bet must be between 100 and your current treasury!'); return; }
    if (!currentBattle) { alert('No active battle!'); return; }
    try { document.getElementById('betSound').play(); } catch (e) { }
    try { const t = document.getElementById('thinkingLoop'); t.pause(); t.currentTime = 0; } catch (e) { }
    runSimulation(side, bet);
}

function restartGame() {
    playerCurrency = 500;
    battleCount = 0;
    currentBattle = null;
    document.getElementById('battleHistory').innerHTML = '';
    document.getElementById('gameScreen').classList.remove('hidden');
    document.getElementById('gameOver').classList.add('hidden');
    document.getElementById('gameWon').classList.add('hidden');
    document.getElementById('currency').textContent = playerCurrency;
    currentBattle = generateBattle();
    updateDisplay(currentBattle);
    setButtonsDisabled(false);
    try { const t = document.getElementById('thinkingLoop'); t.currentTime = 0; t.play(); } catch (e) { }
}

window.onload = function () { restartGame(); };

// To give access to the html on click functions
window.gamble = gamble;
window.setBetMin = setBetMin;
window.setBetMax = setBetMax;
window.restartGame = restartGame;
// Pure functions — no DOM, no side effects. Easy to test.

export const HIDDEN_N = 1_000_000_000;

export const growthFormulas = [
    "n","2n","3n","n^2","2n^2","n^3","0.5n^2",
    "sqrt(n)","log(n)","n log(n)",
    "1000","500","2000",
    "1/n","1/sqrt(n)","1/log(n)",
    "500 + n^2","500 + n^3",
    "1000 + n","1000 + 2n",
    "0.1n^3","0.01n^3",
    "2^((log2 n))","2^(log2 n * 1.2)",
    "n^2.5"
];

export const characterClasses = [
    { name: "Warrior",    initial: "W", color: "#e74c3c" },
    { name: "Mage",       initial: "M", color: "#9b59b6" },
    { name: "Rogue",      initial: "R", color: "#16a085" },
    { name: "Paladin",    initial: "P", color: "#f1c40f" },
    { name: "Archer",     initial: "A", color: "#27ae60" },
    { name: "Necromancer",initial: "N", color: "#2c3e50" },
    { name: "Monk",       initial: "K", color: "#f39c12" },
    { name: "Berserker",  initial: "B", color: "#c0392b" },
    { name: "Ranger",     initial: "G", color: "#2ecc71" },
    { name: "Assassin",   initial: "S", color: "#34495e" }
];


export function log2(x) {
    return Math.log(x) / Math.log(2);
}

export function getStatValue(formula, n) {
    const safeN = n <= 1 ? 2 : n;
    switch (formula) {
        case "n": return n;
        case "2n": return 2 * n;
        case "3n": return 3 * n;
        case "n^2": return n * n;
        case "2n^2": return 2 * n * n;
        case "n^3": return n * n * n;
        case "0.5n^2": return 0.5 * n * n;
        case "sqrt(n)": return Math.sqrt(n);
        case "log(n)": return Math.log(safeN);
        case "n log(n)": return n * Math.log(safeN);
        case "1000": return 1000;
        case "500": return 500;
        case "2000": return 2000;
        case "1/n": return 1 / safeN;
        case "1/sqrt(n)": return 1 / Math.sqrt(safeN);
        case "1/log(n)": return 1 / Math.log(safeN);
        case "500 + n^2": return 500 + n * n;
        case "500 + n^3": return 500 + n * n * n;
        case "1000 + n": return 1000 + n;
        case "1000 + 2n": return 1000 + 2 * n;
        case "0.1n^3": return 0.1 * n * n * n;
        case "0.01n^3": return 0.01 * n * n * n;
        case "2^((log2 n))": return Math.pow(2, log2(safeN));
        case "2^(log2 n * 1.2)": return Math.pow(2, log2(safeN) * 1.2);
        case "n^2.5": return Math.pow(n, 2.5);
        default: return 500;
    }
}

export function simulateBattleAtN(left, right, n) {
    const L = {
        health: getStatValue(left.healthFormula, n),
        attack: getStatValue(left.attackFormula, n)
    };
    const R = {
        health: getStatValue(right.healthFormula, n),
        attack: getStatValue(right.attackFormula, n)
    };
    const wAtkEff = L.attack <= 0 ? 1e-6 : L.attack;
    const mAtkEff = R.attack <= 0 ? 1e-6 : R.attack;
    const warriorAttacksToSlayMage = Math.ceil(R.health / wAtkEff);
    const mageAttacksToSlayWarrior = Math.ceil(L.health / mAtkEff);
    const finalMageHP = R.health - warriorAttacksToSlayMage * L.attack;
    const finalWarriorHP = L.health - mageAttacksToSlayWarrior * R.attack;

    let winner;
    if (warriorAttacksToSlayMage < mageAttacksToSlayWarrior) winner = "left";
    else if (mageAttacksToSlayWarrior < warriorAttacksToSlayMage) winner = "right";
    else {
        const mo = -finalMageHP, wo = -finalWarriorHP;
        if (mo > wo) winner = "left";
        else if (wo > mo) winner = "right";
        else winner = Math.random() < 0.5 ? "left" : "right";
    }
    return {
        winner,
        warriorAttacksToSlayMage,
        mageAttacksToSlayWarrior,
        finalWarriorHP,
        finalMageHP,
        leftStats: L,
        rightStats: R
    };
}

export function simulateBattleFinal(left, right) {
    return simulateBattleAtN(left, right, HIDDEN_N);
}

// Game state helpers — also pure
export function calculateWinnings(currentCurrency, bet, won) {
    return won ? currentCurrency + Math.floor(bet) : currentCurrency - bet;
}

export function checkGameEnd(currency) {
    if (currency >= 10000) return 'won';
    if (currency <= 99) return 'lost';
    return 'continue';
}

export function isValidBet(bet, currency) {
    return bet >= 100 && bet <= currency;
}
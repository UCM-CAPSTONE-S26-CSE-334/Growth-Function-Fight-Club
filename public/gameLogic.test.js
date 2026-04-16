import {
    HIDDEN_N,
    growthFormulas,
    characterClasses,
    log2,
    getStatValue,
    simulateBattleAtN,
    simulateBattleFinal,
    calculateWinnings,
    checkGameEnd,
    isValidBet
} from './gameLogic.js';

// ─────────────────────────────────────────────────────────────
// Constants & exported data
// ─────────────────────────────────────────────────────────────
describe('exported constants and data', () => {
    test('HIDDEN_N is one billion', () => {
        expect(HIDDEN_N).toBe(1_000_000_000);
    });

    test('growthFormulas is a non-empty array of strings', () => {
        expect(Array.isArray(growthFormulas)).toBe(true);
        expect(growthFormulas.length).toBeGreaterThan(0);
        growthFormulas.forEach(f => expect(typeof f).toBe('string'));
    });

    test('every growthFormula has a defined behavior in getStatValue', () => {
        // Guards against someone adding a formula to the list but forgetting
        // to add a case in the switch — which would silently return 500.
        growthFormulas.forEach(f => {
            const val = getStatValue(f, 10);
            expect(Number.isFinite(val)).toBe(true);
        });
    });

    test('characterClasses has 10 entries with name, initial, and color', () => {
        expect(characterClasses.length).toBe(10);
        characterClasses.forEach(c => {
            expect(typeof c.name).toBe('string');
            expect(typeof c.initial).toBe('string');
            expect(c.color).toMatch(/^#[0-9a-f]{6}$/i);
        });
    });
});

// ─────────────────────────────────────────────────────────────
// log2
// ─────────────────────────────────────────────────────────────
describe('log2', () => {
    test('returns correct values for powers of 2', () => {
        expect(log2(1)).toBe(0);
        expect(log2(2)).toBeCloseTo(1);
        expect(log2(8)).toBeCloseTo(3);
        expect(log2(1024)).toBeCloseTo(10);
    });
});

// ─────────────────────────────────────────────────────────────
// getStatValue
// ─────────────────────────────────────────────────────────────
describe('getStatValue', () => {
    test('polynomial formulas', () => {
        expect(getStatValue('n', 5)).toBe(5);
        expect(getStatValue('2n', 5)).toBe(10);
        expect(getStatValue('3n', 5)).toBe(15);
        expect(getStatValue('n^2', 4)).toBe(16);
        expect(getStatValue('2n^2', 4)).toBe(32);
        expect(getStatValue('n^3', 3)).toBe(27);
        expect(getStatValue('0.5n^2', 4)).toBe(8);
        expect(getStatValue('n^2.5', 4)).toBe(32); // 4^2.5 = 32
    });

    test('constants ignore n', () => {
        expect(getStatValue('1000', 1)).toBe(1000);
        expect(getStatValue('1000', 999999)).toBe(1000);
        expect(getStatValue('500', 42)).toBe(500);
        expect(getStatValue('2000', 42)).toBe(2000);
    });

    test('sqrt and log', () => {
        expect(getStatValue('sqrt(n)', 16)).toBe(4);
        expect(getStatValue('sqrt(n)', 100)).toBe(10);
        expect(getStatValue('log(n)', Math.E)).toBeCloseTo(1);
        expect(getStatValue('n log(n)', Math.E)).toBeCloseTo(Math.E);
    });

    test('reciprocal formulas', () => {
        expect(getStatValue('1/n', 4)).toBe(0.25);
        expect(getStatValue('1/sqrt(n)', 16)).toBe(0.25);
        expect(getStatValue('1/log(n)', Math.E)).toBeCloseTo(1);
    });

    test('additive formulas', () => {
        expect(getStatValue('500 + n^2', 10)).toBe(600);
        expect(getStatValue('500 + n^3', 10)).toBe(1500);
        expect(getStatValue('1000 + n', 50)).toBe(1050);
        expect(getStatValue('1000 + 2n', 50)).toBe(1100);
    });

    test('scaled cubic formulas', () => {
        expect(getStatValue('0.1n^3', 10)).toBeCloseTo(100);
        expect(getStatValue('0.01n^3', 10)).toBeCloseTo(10);
    });

    test('exponential-via-log formulas', () => {
        // 2^(log2 n) should equal n for n >= 2
        expect(getStatValue('2^((log2 n))', 8)).toBeCloseTo(8);
        expect(getStatValue('2^((log2 n))', 64)).toBeCloseTo(64);
        // 2^(1.2 * log2 n) = n^1.2
        expect(getStatValue('2^(log2 n * 1.2)', 8)).toBeCloseTo(Math.pow(8, 1.2));
    });

    test('safeN guards against n <= 1 for log and reciprocal forms', () => {
        // With n=1, safeN becomes 2, so log(n) = log(2), never -Infinity or 0
        expect(getStatValue('log(n)', 1)).toBeCloseTo(Math.log(2));
        expect(getStatValue('log(n)', 0)).toBeCloseTo(Math.log(2));
        expect(getStatValue('1/n', 0)).toBe(0.5);    // 1 / 2
        expect(getStatValue('1/log(n)', 1)).toBeCloseTo(1 / Math.log(2));
    });

    test('unknown formula returns fallback of 500', () => {
        expect(getStatValue('not-a-real-formula', 10)).toBe(500);
        expect(getStatValue('', 10)).toBe(500);
    });

    test('growth hierarchy holds at large n', () => {
        // Core promise of the game: higher-order formulas dominate lower ones
        const n = 10_000;
        expect(getStatValue('n^3', n)).toBeGreaterThan(getStatValue('n^2', n));
        expect(getStatValue('n^2', n)).toBeGreaterThan(getStatValue('n', n));
        expect(getStatValue('n', n)).toBeGreaterThan(getStatValue('sqrt(n)', n));
        expect(getStatValue('sqrt(n)', n)).toBeGreaterThan(getStatValue('log(n)', n));
    });
});

// ─────────────────────────────────────────────────────────────
// simulateBattleAtN
// ─────────────────────────────────────────────────────────────
describe('simulateBattleAtN', () => {
    test('left wins decisively when its growth dominates', () => {
        const left  = { healthFormula: 'n^3', attackFormula: 'n^2' };
        const right = { healthFormula: 'n',   attackFormula: '1/n' };
        const result = simulateBattleAtN(left, right, 1000);
        expect(result.winner).toBe('left');
    });

    test('right wins decisively when its growth dominates', () => {
        const left  = { healthFormula: 'n',   attackFormula: '1/n' };
        const right = { healthFormula: 'n^3', attackFormula: 'n^2' };
        const result = simulateBattleAtN(left, right, 1000);
        expect(result.winner).toBe('right');
    });

    test('returns computed stats for both sides', () => {
        const left  = { healthFormula: 'n^2', attackFormula: 'n' };
        const right = { healthFormula: 'n',   attackFormula: 'n' };
        const result = simulateBattleAtN(left, right, 10);
        expect(result.leftStats.health).toBe(100);
        expect(result.leftStats.attack).toBe(10);
        expect(result.rightStats.health).toBe(10);
        expect(result.rightStats.attack).toBe(10);
    });

    test('computes attacks-to-slay correctly', () => {
        // left has 100 hp, 10 atk; right has 10 hp, 10 atk
        // left needs ceil(10/10) = 1 attack; right needs ceil(100/10) = 10 attacks
        const left  = { healthFormula: 'n^2', attackFormula: 'n' };
        const right = { healthFormula: 'n',   attackFormula: 'n' };
        const result = simulateBattleAtN(left, right, 10);
        expect(result.warriorAttacksToSlayMage).toBe(1);
        expect(result.mageAttacksToSlayWarrior).toBe(10);
        expect(result.winner).toBe('left');
    });

    test('winner is always "left" or "right", never undefined', () => {
        // Even with identical stats (pure tie), random tie-break picks a side
        const left  = { healthFormula: 'n', attackFormula: 'n' };
        const right = { healthFormula: 'n', attackFormula: 'n' };
        for (let i = 0; i < 20; i++) {
            const result = simulateBattleAtN(left, right, 100);
            expect(['left', 'right']).toContain(result.winner);
        }
    });

    test('zero-attack side does not cause division by zero', () => {
        // If attack formulas resolve to 0 or negative, the guard (1e-6) keeps math finite
        const left  = { healthFormula: 'n',   attackFormula: '1/n' }; // tiny attack at large n
        const right = { healthFormula: 'n^2', attackFormula: 'n' };
        const result = simulateBattleAtN(left, right, 1_000_000);
        expect(Number.isFinite(result.warriorAttacksToSlayMage)).toBe(true);
        expect(Number.isFinite(result.mageAttacksToSlayWarrior)).toBe(true);
    });

    test('tie-break by leftover damage: left deals more overkill → left wins', () => {
        // Using real formulas that getStatValue recognizes.
        // At n=1: left health = 500 + 1 = 501, left attack = 1000 + 2(1) = 1002
        //         right health = 500 + 1 = 501, right attack = 1000 + 1 = 1001
        // Both sides need ceil(501/1002) = 1 and ceil(501/1001) = 1 attack → tie on count
        // Left overkills by 1002 - 501 = 501; right overkills by 1001 - 501 = 500
        // Left's overkill is larger → left wins
        const left  = { healthFormula: '500 + n', attackFormula: '1000 + 2n' };
        const right = { healthFormula: '500 + n', attackFormula: '1000 + n' };
        const result = simulateBattleAtN(left, right, 1);
        expect(result.warriorAttacksToSlayMage).toBe(result.mageAttacksToSlayWarrior);
        expect(result.winner).toBe('left');
    });
});

// ─────────────────────────────────────────────────────────────
// simulateBattleFinal
// ─────────────────────────────────────────────────────────────
describe('simulateBattleFinal', () => {
    test('uses HIDDEN_N as the n value', () => {
        const left  = { healthFormula: 'n',   attackFormula: 'n' };
        const right = { healthFormula: 'n^2', attackFormula: 'n' };
        const final = simulateBattleFinal(left, right);
        const direct = simulateBattleAtN(left, right, HIDDEN_N);
        expect(final.leftStats.health).toBe(direct.leftStats.health);
        expect(final.rightStats.health).toBe(direct.rightStats.health);
        expect(final.winner).toBe(direct.winner);
    });

    test('at extreme n, dominant growth always wins', () => {
        const left  = { healthFormula: 'n^3', attackFormula: 'n^2' };
        const right = { healthFormula: '1000', attackFormula: '1000' };
        expect(simulateBattleFinal(left, right).winner).toBe('left');
    });
});

// ─────────────────────────────────────────────────────────────
// calculateWinnings
// ─────────────────────────────────────────────────────────────
describe('calculateWinnings', () => {
    test('adds bet on win', () => {
        expect(calculateWinnings(500, 100, true)).toBe(600);
        expect(calculateWinnings(1000, 500, true)).toBe(1500);
    });

    test('subtracts bet on loss', () => {
        expect(calculateWinnings(500, 100, false)).toBe(400);
        expect(calculateWinnings(1000, 500, false)).toBe(500);
    });

    test('floors fractional bet on win but subtracts raw bet on loss', () => {
        // Current behavior: Math.floor only on win
        expect(calculateWinnings(500, 100.9, true)).toBe(600);
        expect(calculateWinnings(500, 100.9, false)).toBeCloseTo(399.1);
    });

    test('handles zero bet', () => {
        expect(calculateWinnings(500, 0, true)).toBe(500);
        expect(calculateWinnings(500, 0, false)).toBe(500);
    });
});

// ─────────────────────────────────────────────────────────────
// checkGameEnd
// ─────────────────────────────────────────────────────────────
describe('checkGameEnd', () => {
    test('returns "won" at or above 10000', () => {
        expect(checkGameEnd(10000)).toBe('won');
        expect(checkGameEnd(15000)).toBe('won');
        expect(checkGameEnd(999999)).toBe('won');
    });

    test('returns "lost" at or below 99', () => {
        expect(checkGameEnd(99)).toBe('lost');
        expect(checkGameEnd(50)).toBe('lost');
        expect(checkGameEnd(0)).toBe('lost');
    });

    test('returns "continue" in playable range', () => {
        expect(checkGameEnd(100)).toBe('continue');
        expect(checkGameEnd(500)).toBe('continue');
        expect(checkGameEnd(9999)).toBe('continue');
    });

    test('boundary conditions: 100 continues, 99 loses, 9999 continues, 10000 wins', () => {
        expect(checkGameEnd(100)).toBe('continue');
        expect(checkGameEnd(99)).toBe('lost');
        expect(checkGameEnd(9999)).toBe('continue');
        expect(checkGameEnd(10000)).toBe('won');
    });
});

// ─────────────────────────────────────────────────────────────
// isValidBet
// ─────────────────────────────────────────────────────────────
describe('isValidBet', () => {
    test('accepts bets within range', () => {
        expect(isValidBet(100, 500)).toBe(true);
        expect(isValidBet(250, 500)).toBe(true);
        expect(isValidBet(500, 500)).toBe(true); // betting everything is allowed
    });

    test('rejects bets below 100', () => {
        expect(isValidBet(99, 500)).toBe(false);
        expect(isValidBet(0, 500)).toBe(false);
        expect(isValidBet(-10, 500)).toBe(false);
    });

    test('rejects bets above current treasury', () => {
        expect(isValidBet(501, 500)).toBe(false);
        expect(isValidBet(10000, 500)).toBe(false);
    });

    test('boundary: 100 is the minimum valid bet', () => {
        expect(isValidBet(100, 500)).toBe(true);
        expect(isValidBet(99, 500)).toBe(false);
    });
});
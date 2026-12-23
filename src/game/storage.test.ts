import { describe, expect, it } from "vitest";
import { DIFFICULTY_ORDER, NIGHTS } from "./constants";
import { Simulation } from "./sim";
import {
  STORAGE_KEY,
  bestKey,
  defaultSave,
  normalizeSave,
  readSave,
  recordNightResult,
  setDifficulty,
  setMuted,
  starsFor,
  withInProgress,
  writeSave,
  type StorageLike,
} from "./storage";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike = {
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return { storage, dump: () => Object.fromEntries(data) };
}

function snapshotOf(seed = 1225, night = 1) {
  const sim = new Simulation(seed, { night });
  sim.place("painter", "red", 8, 5, 1);
  sim.place("wrapper", "", 9, 5, 1);
  for (let i = 0; i < 140; i++) sim.step();
  return sim.serialize();
}

describe("sauvegarde de L'Atelier des Lutins", () => {
  it("part de valeurs par defaut coherentes", () => {
    const save = defaultSave();
    expect(save.version).toBe(1);
    expect(save.difficulty).toBe("lutin");
    expect(save.muted).toBe(false);
    expect(save.music).toBe(0.7);
    expect(save.sfx).toBe(0.85);
    expect(save.quality).toBe("auto");
    expect(save.unlocked).toBe(1);
    expect(save.completed).toEqual([]);
    expect(save.best).toEqual({});
    expect(save.inProgress).toBeNull();
  });

  it("normalise des donnees abimees sans bloquer", () => {
    for (const raw of [null, undefined, "{broken", 42, "x", [], true]) {
      const save = normalizeSave(raw);
      expect(save).toEqual(defaultSave());
    }
    const save = normalizeSave({
      difficulty: "inconnue",
      muted: "oui",
      unlocked: 99,
      completed: [1, 1, 5, "2", -1],
      best: {
        [bestKey("lutin", 1)]: { night: 1, difficulty: "lutin", stars: 3, gifts: 30, delivered: 4, wrong: 0, bestCombo: 2, timeLeft: 80, gold: 300 },
        "lutin:2": { night: 2, difficulty: "inconnue", stars: 3 },
        "fake:1": { night: 1, difficulty: "lutin", stars: 3 },
      },
      inProgress: { version: 1, night: 1 },
    });
    expect(save.difficulty).toBe("lutin");
    expect(save.muted).toBe(false);
    expect(save.music).toBe(0.7);
    expect(save.sfx).toBe(0.85);
    expect(save.quality).toBe("auto");
    expect(save.unlocked).toBe(2);
    expect(save.completed).toEqual([1]);
    expect(Object.keys(save.best)).toEqual([bestKey("lutin", 1)]);
    expect(save.inProgress).toBeNull();
  });

  it("garde les preferences valides et ignore les valeurs inconnues", () => {
    const base = defaultSave();
    for (const id of DIFFICULTY_ORDER) {
      expect(setDifficulty(base, id).difficulty).toBe(id);
    }
    expect(setDifficulty(base, "triche" as never).difficulty).toBe("lutin");
    expect(setMuted(base, true).muted).toBe(true);
    expect(setMuted(setMuted(base, true), false).muted).toBe(false);
  });

  it("normalise les volumes separes et la qualite graphique", () => {
    const clamped = normalizeSave({ music: 2, sfx: -1, quality: "ultra" });
    expect([clamped.music, clamped.sfx, clamped.quality]).toEqual([1, 0, "auto"]);
    const kept = normalizeSave({ music: 0.3, sfx: 0.5, quality: "low" });
    expect([kept.music, kept.sfx, kept.quality]).toEqual([0.3, 0.5, "low"]);
  });

  it("lit et ecrit dans le stockage local, tolerant au JSON abime", () => {
    const { storage, dump } = fakeStorage();
    const save = setMuted(setDifficulty(defaultSave(), "apprenti"), true);
    writeSave(save, storage);
    expect(JSON.parse(dump()[STORAGE_KEY]).difficulty).toBe("apprenti");
    expect(readSave(storage)).toMatchObject({ difficulty: "apprenti", muted: true });
    expect(readSave(fakeStorage({ [STORAGE_KEY]: "{broken" }).storage)).toEqual(defaultSave());
    const failing: StorageLike = {
      getItem: () => {
        throw new Error("bloque");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(readSave(failing)).toEqual(defaultSave());
    expect(() => writeSave(save, failing)).not.toThrow();
  });

  it("conserve une nuit en cours valide et rejette les instantanes casses", () => {
    const { storage } = fakeStorage();
    const snapshot = snapshotOf();
    let save = withInProgress(defaultSave(), snapshot);
    expect(save.inProgress?.night).toBe(1);
    save = writeSave(save, storage);
    const reloaded = readSave(storage);
    expect(reloaded.inProgress?.buildings).toHaveLength(snapshot.buildings.length);
    expect(Simulation.restore(reloaded.inProgress)).not.toBeNull();

    const broken = normalizeSave({ unlocked: 1, inProgress: { ...snapshot, buildings: [{ id: 1, kind: "hacker", x: 0, z: 0, dir: 0, phase: "idle", item: null, items: [], p: 0, timer: 0, duration: 1, ops: 0, repairClicks: 0, flash: 0, rr: 0, blockedT: 0, outRel: "front", sort: { mode: "alt2", filter: "red", match: "left", other: "front" } }] } });
    expect(broken.inProgress).toBeNull();
    const locked = normalizeSave({ unlocked: 1, inProgress: { ...snapshot, night: 2 } });
    expect(locked.inProgress).toBeNull();
  });

  it("calcule les etoiles d'une nuit reussie", () => {
    expect(starsFor(29, 30, 80, 0)).toBe(0);
    expect(starsFor(30, 30, 80, 0)).toBe(3);
    expect(starsFor(30, 30, 30, 2)).toBe(2);
    expect(starsFor(30, 30, 10, 5)).toBe(1);
  });

  it("debloque la nuit suivante et garde le meilleur record par difficulte", () => {
    const snapshot = snapshotOf();
    let save = withInProgress(defaultSave(), snapshot);
    save = recordNightResult(save, {
      night: 1,
      difficulty: "lutin",
      won: true,
      gifts: 30,
      delivered: 32,
      wrong: 2,
      bestCombo: 4,
      timeLeft: 40,
      gold: 620,
    });
    expect(save.unlocked).toBe(2);
    expect(save.completed).toEqual([1]);
    expect(save.inProgress).toBeNull();
    const first = save.best[bestKey("lutin", 1)];
    expect(first.stars).toBe(2);
    expect(first.delivered).toBe(32);

    const worse = recordNightResult(save, {
      night: 1,
      difficulty: "lutin",
      won: true,
      gifts: 30,
      delivered: 31,
      wrong: 2,
      bestCombo: 3,
      timeLeft: 50,
      gold: 610,
    });
    expect(worse.best[bestKey("lutin", 1)].delivered).toBe(32);

    const better = recordNightResult(save, {
      night: 1,
      difficulty: "lutin",
      won: true,
      gifts: 30,
      delivered: 30,
      wrong: 0,
      bestCombo: 7,
      timeLeft: 90,
      gold: 650,
    });
    expect(better.best[bestKey("lutin", 1)].stars).toBe(3);
    expect(better.best[bestKey("lutin", 1)].bestCombo).toBe(7);

    const otherDiff = recordNightResult(better, {
      night: 1,
      difficulty: "grand-faiseur",
      won: true,
      gifts: 30,
      delivered: 30,
      wrong: 1,
      bestCombo: 5,
      timeLeft: 70,
      gold: 500,
    });
    expect(otherDiff.best[bestKey("grand-faiseur", 1)]).toBeDefined();
    expect(otherDiff.best[bestKey("lutin", 1)].stars).toBe(3);
  });

  it("une defaite ne debloque rien et efface la reprise", () => {
    const save = withInProgress(defaultSave(), snapshotOf());
    const lost = recordNightResult(save, {
      night: 1,
      difficulty: "lutin",
      won: false,
      gifts: 12,
      delivered: 12,
      wrong: 3,
      bestCombo: 2,
      timeLeft: 0,
      gold: 100,
    });
    expect(lost.unlocked).toBe(1);
    expect(lost.completed).toEqual([]);
    expect(lost.best).toEqual({});
    expect(lost.inProgress).toBeNull();
  });

  it("termine les trois nuits de la campagne", () => {
    let save = defaultSave();
    for (const night of NIGHTS) {
      save = recordNightResult(save, {
        night: night.id,
        difficulty: "lutin",
        won: true,
        gifts: night.giftTarget,
        delivered: night.giftTarget,
        wrong: 0,
        bestCombo: 6,
        timeLeft: 70,
        gold: 500,
      });
    }
    expect(save.completed).toEqual([1, 2, 3]);
    expect(save.unlocked).toBe(3);
    expect(Object.keys(save.best)).toHaveLength(3);
  });
});

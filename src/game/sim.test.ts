import { describe, expect, it } from "vitest";
import {
  COSTS,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DIR_ARROWS,
  DIR_NAMES,
  GRID_H,
  GRID_W,
  NIGHTS,
  TUNE,
  fmtClock,
  leftOf,
  makeRng,
  rightOf,
  rotCW,
} from "./constants";
import { Simulation, armAngle, isSimSnapshot, itemMatches, relDir } from "./sim";

function playable(seed = 1225): Simulation {
  return new Simulation(seed);
}

describe("constantes", () => {
  it("formate l'horloge de la nuit", () => {
    expect(fmtClock(720)).toBe("12:00");
    expect(fmtClock(0)).toBe("00:00");
    expect(fmtClock(59.2)).toBe("01:00");
    expect(fmtClock(60)).toBe("01:00");
  });

  it("tourne les directions dans le bon sens", () => {
    expect(rotCW(0)).toBe(1);
    expect(rotCW(3)).toBe(0);
    expect(leftOf(1)).toBe(0);
    expect(rightOf(1)).toBe(2);
    expect(DIR_NAMES).toHaveLength(4);
    expect(DIR_ARROWS).toHaveLength(4);
  });

  it("produit un aleatoire deterministe", () => {
    const a = makeRng(42);
    const b = makeRng(42);
    expect(Array.from({ length: 5 }, () => a())).toEqual(Array.from({ length: 5 }, () => b()));
  });
});

describe("Simulation", () => {
  it("installe la chaine de depart et la commande tutorielle", () => {
    const sim = playable();
    expect(sim.grid).toHaveLength(GRID_W * GRID_H);
    expect(sim.cell(2, 5)?.kind).toBe("spawner");
    expect(sim.cell(7, 5)?.kind).toBe("workbench");
    expect(sim.cell(10, 5)?.kind).toBe("catapult");
    expect(sim.orders).toHaveLength(1);
    expect(sim.orders[0].spec).toEqual({ type: "train", color: "red", wrapped: true });
    expect(sim.gold).toBe(TUNE.startGold);
  });

  it("applique les regles de placement et de remboursement", () => {
    const sim = playable();
    const before = sim.gold;
    expect(sim.place("conveyor", "", 0, 0, 1).ok).toBe(true);
    expect(sim.gold).toBe(before - COSTS.conveyor);
    const rotate = sim.place("conveyor", "", 0, 0, 2);
    expect(rotate.ok).toBe(true);
    expect(rotate.rotated).toBe(true);
    expect(sim.gold).toBe(before - COSTS.conveyor);
    expect(sim.place("painter", "red", 2, 5, 1).reason).toBe("Case occupée");
    sim.gold = 0;
    expect(sim.place("painter", "red", 0, 0, 1).reason).toBe("Pas assez d'or");
    sim.gold = 100;
    expect(sim.demolish(0, 0)).toBe(true);
    expect(sim.gold).toBe(100 + Math.floor(COSTS.conveyor * 0.8));
  });

  it("livre la premiere commande avec peinture et emballage", () => {
    const sim = playable();
    expect(sim.place("painter", "red", 8, 5, 1).ok).toBe(true);
    expect(sim.place("wrapper", "", 9, 5, 1).ok).toBe(true);
    expect(sim.cell(8, 5)?.kind).toBe("painter");
    expect(sim.cell(9, 5)?.kind).toBe("wrapper");
    let delivered = false;
    for (let i = 0; i < 900 && sim.status === "playing"; i++) {
      sim.step();
      for (const event of sim.drainEvents()) {
        if (event.t === "delivered" && event.ok) delivered = true;
      }
      if (delivered) break;
    }
    expect(delivered).toBe(true);
    expect(sim.gifts).toBeGreaterThanOrEqual(1);
    expect(sim.delivered).toBeGreaterThanOrEqual(1);
    expect(sim.wrong).toBe(0);
  });

  it("reste deterministe a graine egale", () => {
    const a = playable(77);
    const b = playable(77);
    for (let i = 0; i < 200; i++) {
      a.step();
      b.step();
    }
    a.drainEvents();
    b.drainEvents();
    expect(a.gold).toBe(b.gold);
    expect(a.gifts).toBe(b.gifts);
    expect(a.orders.map((o) => o.spec)).toEqual(b.orders.map((o) => o.spec));
    expect(a.timeLeft).toBeCloseTo(b.timeLeft, 6);
  });

  it("filtre les objets et oriente les sorties", () => {
    const item = { type: "train" as const, material: "wood" as const, color: "red" as const, wrapped: true, ribbon: true };
    expect(itemMatches(item, "red")).toBe(true);
    expect(itemMatches(item, "blue")).toBe(false);
    expect(itemMatches(item, "wrapped")).toBe(true);
    expect(itemMatches(item, "train")).toBe(true);
    expect(itemMatches(item, "raw")).toBe(false);
    expect(relDir(1, "front")).toBe(1);
    expect(relDir(1, "left")).toBe(0);
    expect(relDir(1, "right")).toBe(2);
    expect(armAngle("loading", 1, 0)).toBeCloseTo(-0.85, 3);
    expect(armAngle("swing", 1, TUNE.catapultSwing)).toBeCloseTo(1.15, 3);
  });

  it("termine la nuit quand le temps est ecoule", () => {
    const sim = playable();
    sim.timeLeft = 0.05;
    sim.step();
    expect(sim.status).toBe("lost");
    expect(sim.timeLeft).toBe(0);
  });

  it("configure les trois nuits et les trois difficultes", () => {
    expect(NIGHTS).toHaveLength(3);
    expect(NIGHTS[0].giftTarget).toBe(30);
    expect(NIGHTS[1].giftTarget).toBe(36);
    expect(NIGHTS[2].giftTarget).toBe(42);
    expect(NIGHTS[2].nightLength).toBeLessThan(NIGHTS[0].nightLength);
    expect(DIFFICULTY_ORDER).toEqual(["apprenti", "lutin", "grand-faiseur"]);
    expect(DIFFICULTIES.lutin.goldDelta).toBe(0);
    expect(DIFFICULTIES.apprenti.goldDelta).toBeGreaterThan(0);
    expect(DIFFICULTIES["grand-faiseur"].goldDelta).toBeLessThan(0);

    const night2 = new Simulation(1225, { night: 2 });
    expect(night2.night).toBe(2);
    expect(night2.giftTarget).toBe(36);
    expect(night2.gold).toBe(450);
    const night3 = new Simulation(1225, { night: 3 });
    expect(night3.timeLeft).toBe(660);
    expect(night3.gold).toBe(420);

    const easy = new Simulation(1225, { difficulty: "apprenti" });
    const hard = new Simulation(1225, { difficulty: "grand-faiseur" });
    expect(easy.gold).toBe(530);
    expect(hard.gold).toBe(380);
    expect(easy.orders[0].duration).toBeGreaterThan(playable().orders[0].duration);
    expect(hard.orders[0].duration).toBeLessThan(playable().orders[0].duration);
    expect(easy.overheatEvery).toBeGreaterThan(playable().overheatEvery);
    expect(hard.overheatEvery).toBeLessThan(playable().overheatEvery);
    expect(hard.expirePenalty).toBeGreaterThan(playable().expirePenalty);
  });

  it("passe en decollage quand la hotte atteint l'objectif de la nuit", () => {
    const sim = playable();
    sim.gifts = sim.giftTarget - 1;
    expect(sim.place("painter", "red", 8, 5, 1).ok).toBe(true);
    expect(sim.place("wrapper", "", 9, 5, 1).ok).toBe(true);
    for (let i = 0; i < 2000 && sim.status === "playing"; i++) sim.step();
    expect(sim.status).toBe("takeoff");
    expect(sim.gifts).toBe(sim.giftTarget);
  });

  it("serialise et restaure une nuit en cours de facon deterministe", () => {
    const original = new Simulation(7, { night: 2, difficulty: "apprenti" });
    expect(original.place("painter", "red", 8, 5, 1).ok).toBe(true);
    expect(original.place("wrapper", "", 9, 5, 1).ok).toBe(true);
    expect(original.place("conveyor", "", 4, 2, 1).ok).toBe(true);
    for (let i = 0; i < 150; i++) original.step();
    const snap = original.serialize();
    expect(isSimSnapshot(snap)).toBe(true);
    const parsed = JSON.parse(JSON.stringify(snap));
    const restored = Simulation.restore(parsed);
    expect(restored).not.toBeNull();
    expect(restored!.night).toBe(2);
    expect(restored!.difficulty).toBe("apprenti");
    expect(restored!.gold).toBe(original.gold);
    expect(restored!.gifts).toBe(original.gifts);
    expect(restored!.timeLeft).toBeCloseTo(original.timeLeft, 6);
    expect([...restored!.buildings.keys()].sort()).toEqual([...original.buildings.keys()].sort());
    expect(restored!.items.size).toBe(original.items.size);
    expect(restored!.orders.map((o) => o.spec)).toEqual(original.orders.map((o) => o.spec));
    expect(restored!.events.some((e) => e.t === "built")).toBe(true);
    expect(restored!.events.some((e) => e.t === "itemNew")).toBe(true);

    for (let i = 0; i < 120; i++) {
      original.step();
      restored!.step();
    }
    expect(restored!.gold).toBe(original.gold);
    expect(restored!.gifts).toBe(original.gifts);
    expect(restored!.wrong).toBe(original.wrong);
    expect(restored!.timeLeft).toBeCloseTo(original.timeLeft, 6);
    expect(restored!.orders.map((o) => o.spec)).toEqual(original.orders.map((o) => o.spec));
    expect(restored!.buildings.size).toBe(original.buildings.size);
    expect(restored!.items.size).toBe(original.items.size);
  });

  it("refuse un instantane corrompu sans lever d'exception", () => {
    for (const junk of [null, undefined, "x", {}, { version: 1 }, { ...playable().serialize(), version: 2 }]) {
      expect(isSimSnapshot(junk)).toBe(false);
      expect(Simulation.restore(junk)).toBeNull();
    }
    const snap = playable().serialize();
    expect(Simulation.restore({ ...snap, buildings: [{ kind: "conveyor" }] })).toBeNull();
    expect(Simulation.restore({ ...snap, orders: [{ id: 1, spec: { type: "raw", color: "none", wrapped: false }, time: 1, duration: 1, reward: 1 }] })).toBeNull();
  });
});

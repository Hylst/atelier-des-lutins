import { describe, expect, it } from "vitest";
import {
  COSTS,
  DIR_ARROWS,
  DIR_NAMES,
  GRID_H,
  GRID_W,
  TUNE,
  fmtClock,
  leftOf,
  makeRng,
  rightOf,
  rotCW,
} from "./constants";
import { Simulation, armAngle, itemMatches, relDir } from "./sim";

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
});

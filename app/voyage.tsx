import { useState } from "react";
import {
  Backpack,
  Crown,
  Check,
  LockKeyhole,
  Swords,
  Castle,
  Sparkles,
  Shield,
  Heart,
  Footprints,
  Flame,
  Trophy,
  Sword,
  Gem,
} from "lucide-react";
import { Sheet, Figure, Face } from "./art";
import { KINDS } from "@/lib/battle";
import {
  ITEMS,
  SLOTS,
  DUNGEONS,
  bonuses,
  formatBonus,
  lv,
  unlocked,
  type Profile,
  type Reward,
} from "@/lib/adventure";

type Exit = { close: () => void; p: Profile };
export type RoomId = { id: number; room: number };
const icon = [Sword, Shield, Gem];
const sets = ["Voyage", "Roseaux", "Améthyste", "Braise"];
export const demo = (i: number) => "/d" + i + ".webp";
function LootPic({ id }: { id: number }) {
  return <img className="lootArt" src={"/item" + id + ".webp"} alt="" draggable="false" />;
}
export function VictoryLoot({
  prize,
  wear,
  profile,
}: {
  prize: Reward;
  wear: (id: number) => void;
  profile: Profile;
}) {
  const id = prize.loot[0],
    it = ITEMS[id];
  if (!it) return null;
  const on = profile.equipped.includes(id);
  return (
    <div className={"found tier" + it.tier}>
      <LootPic id={id} />
      <div>
        <h4>{it.name}</h4>
        <small>{formatBonus(it.bonus)}</small>
      </div>
      <button className="secondary" disabled={on} onClick={() => wear(id)}>
        {on ? (
          <>
            <Check />
            Équipé
          </>
        ) : (
          "Équiper"
        )}
      </button>
    </div>
  );
}
export function Bag({
  stock,
  p,
  close,
  wear,
  explore,
}: { stock: () => void; wear: (id: number) => void; explore: (d: number) => void } & Exit) {
  const [id, choose] = useState(() => p.owned.at(-1) ?? 0);
  const it = ITEMS[id],
    owned = p.owned.includes(id),
    worn = p.equipped.includes(id),
    replaced = p.equipped[it.slot];
  const stats = bonuses(p),
    level = lv(p.xp),
    hp = KINDS[p.cls].hp + stats.hp;
  const tier = it.tier - 1;
  const progress = p.clears.reduce((sum, c) => sum + c, 0);
  const won = [...p.wins, ...p.journal.hunts].reduce((sum, c) => sum + c, progress);
  return (
    <Sheet title="Équipement" close={close} style="pack">
      <button className="secondary packStock" onClick={stock}>
        <Backpack />
        Provisions · {p.journal.stock.reduce((a, b) => a + b, 0)}
      </button>
      <div className="bagColumns">
        <div className="paperdoll">
          <div className="portraitScene">
            <div className="gearRow">
              {p.equipped.map((item, slot) => {
                const Icon = icon[slot];
                return (
                  <button
                    key={slot}
                    title={SLOTS[slot]}
                    aria-label={SLOTS[slot] + " · " + (ITEMS[item]?.name ?? "Vide")}
                    onClick={() => choose(item >= 0 ? item : slot)}
                  >
                    {item < 0 ? <Icon /> : <LootPic id={item} />}
                  </button>
                );
              })}
            </div>
            <Figure k={p.cls} h={p.hue} />
            <div className="caption">
              <b>{p.name}</b>
              <span>
                {KINDS[p.cls].name} · Niv. {level}
              </span>
            </div>
          </div>
          <div className="metrics">
            <b>Contre les monstres</b>
            <span>
              <Heart />
              Vitalité <strong>{hp} PV</strong>
            </span>
            <span>
              <Sword />
              Par attaque <strong>+{stats.damage} dég.</strong>
            </span>
            <span>
              <Shield />
              Bouclier initial <strong>+{stats.shield}</strong>
            </span>
            <span>
              <Flame />
              Première frappe <strong>+{stats.power}</strong>
            </span>
            <span>
              <Footprints />
              Premier tour <strong>+{stats.mp} PM</strong>
            </span>
          </div>
        </div>
        <div className="collection">
          <div className="inventoryTop">
            <h3>Mon sac</h3>
            <span>
              {p.owned.length} / {ITEMS.length} objets
            </span>
          </div>
          <div className="inventory">
            {ITEMS.map((item, index) => (
              <button
                key={index}
                aria-label={item.name}
                title={item.name}
                aria-pressed={id === index}
                className={"lootCell tier" + item.tier + (!p.owned.includes(index) ? " locked" : "")}
                onClick={() => choose(index)}
              >
                <LootPic id={index} />
                {p.equipped.includes(index) ? (
                  <Check className="check" />
                ) : !p.owned.includes(index) ? (
                  <LockKeyhole />
                ) : null}
              </button>
            ))}
          </div>
          <div className={"inspect tier" + it.tier}>
            <span>
              {SLOTS[it.slot]} · {sets[it.tier]}
            </span>
            <h3>{it.name}</h3>
            <p>{formatBonus(it.bonus)}</p>
            {owned ? (
              <>
                {!worn && replaced >= 0 && (
                  <small>
                    Remplace {ITEMS[replaced].name} · {formatBonus(ITEMS[replaced].bonus)}
                  </small>
                )}
                <button className={worn ? "secondary full" : "primary full"} onClick={() => wear(id)}>
                  {worn ? "Retirer" : "Équiper"}
                </button>
              </>
            ) : (
              <>
                <small>À gagner dans « {DUNGEONS[tier].rooms[it.slot].name} ».</small>
                <button className="secondary full" onClick={() => explore(tier)}>
                  <Castle />
                  {DUNGEONS[tier].name}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="career">
        <div>
          <Sparkles />
          <span>
            <b>{p.xp} XP</b>
            {level === 99 ? "Niveau maximum" : 100 - (p.xp % 100) + " XP avant le niveau " + (level + 1)}
          </span>
        </div>
        <div>
          <Trophy />
          <span>
            <b>
              {won} victoire{won !== 1 ? "s" : ""} en solo
            </b>
            {progress} donjon{progress !== 1 ? "s" : ""} terminé{progress !== 1 ? "s" : ""}
          </span>
        </div>
        <div>
          <Swords />
          <span>
            <b>Duels en ligne</b>
            {p.pvpWins} V · {p.pvpLosses} D
          </span>
        </div>
      </div>
      <p className="fine">En duel, ni le niveau ni les objets ne donnent de bonus.</p>
    </Sheet>
  );
}
export function Dungeons({
  p,
  id,
  select,
  play,
  bag,
  close,
}: Exit & { id: number; select: (id: number) => void; play: (id: number) => void; bag: () => void }) {
  const d = DUNGEONS[id],
    index = p.rooms[id],
    next = d.rooms[index],
    free = unlocked(p, id);
  const [peek, preview] = useState<number | null>(null);
  const room = d.rooms[peek ?? index],
    boss = d.rooms[2].kind;
  const mob = KINDS[room.kind];
  return (
    <Sheet title="Donjons" close={close} style="journey">
      <nav className="routes" aria-label="Choisir le donjon">
        {DUNGEONS.map((zone, j) => (
          <button
            key={j}
            onClick={() => {
              preview(null);
              select(j);
            }}
            aria-pressed={j === id}
            className={"route r" + j}
          >
            {unlocked(p, j) ? p.clears[j] ? <Check /> : <Castle /> : <LockKeyhole />}
            {zone.name}
          </button>
        ))}
      </nav>
      <div
        className={"vista r" + id}
        style={{
          backgroundImage:
            "linear-gradient(90deg, #08151bbd, transparent 75%), linear-gradient(0deg,#0d1d25ad,transparent 65%), url(" +
            demo(id) +
            ")",
        }}
      >
        <div>
          <span className="badge">
            <Crown />
            {KINDS[boss].name}
          </span>
          <h3>{d.name}</h3>
          <p>{d.desc}</p>
        </div>
        <Figure k={boss} />
      </div>
      <div className="stages">
        {d.rooms.map((r, j) => (
          <button
            key={j}
            aria-label={r.name}
            aria-pressed={(peek ?? index) === j}
            className={index === j && free ? "next" : ""}
            onClick={() => preview(j)}
          >
            <span>{free && j < index ? <Check /> : j === 2 ? <Crown /> : j + 1}</span>
            <div>
              <small>{!free || j > index ? "À venir" : j === index ? "En cours" : "Terminée"}</small>
              <b>{r.name}</b>
            </div>
          </button>
        ))}
      </div>
      <div className="encounter">
        <div className="opponent">
          <Face k={room.kind} />
          <div>
            <h3>{mob.name}</h3>
            <small>
              {mob.hp + (room.bonus?.hp ?? 0)} PV · +{room.xp} XP
            </small>
          </div>
        </div>
        <div className="prize">
          <LootPic id={room.loot} />
          <div>
            <small>{p.owned.includes(room.loot) ? "Déjà dans le sac" : "Butin garanti"}</small>
            <b>{ITEMS[room.loot].name}</b>
          </div>
        </div>
      </div>
      <p className="roomBrief">{mob.desc}</p>
      <footer>
        <button className="secondary" onClick={bag}>
          <Backpack />
          Mon sac
        </button>
        {free ? (
          <button className="primary" onClick={() => play(id)}>
            <Swords />
            {index === 2 ? "Affronter " + KINDS[next.kind].name : "Entrer en salle " + (index + 1)}
          </button>
        ) : (
          <button
            className="secondary"
            onClick={() => {
              preview(null);
              select(id - 1);
            }}
          >
            <LockKeyhole />
            Terminer « {DUNGEONS[id - 1].name} »
          </button>
        )}
      </footer>
      <p className="fine">
        {p.clears[id] > 0 ? "Donjon terminé " + p.clears[id] + " fois. " : ""}La partie est sauvegardée
        après chaque salle.
      </p>
    </Sheet>
  );
}

import { useState } from "react";
import {
  Footprints,
  FlaskConical,
  Check,
  LockKeyhole,
  Backpack,
  ScrollText,
  Sparkles,
  MessageCircle,
} from "lucide-react";
import { Sheet, Figure, type Profile } from "./art";
import { nodes } from "./world";
import {
  bottles,
  effects,
  flora,
  objective,
  names,
  ready,
  quests,
  goals,
  current,
  marks,
  type Change,
  type Spot,
} from "@/lib/vale";
type Props = { p: Profile; close: () => void; apply: (c: Change) => void; go: (s: Spot) => void };
const job = ["Herboriste du bourg", "Mineur des cols", "Maîtresse de forge"];
const thanks = [
  "La vallée a retrouvé sa voix. Garde des lys pour les jours difficiles.",
  "Je vois de la lumière au bout de chaque galerie. Merci, l’ami.",
  "Le feu brûle enfin à sa juste mesure. Ton arme en garde le souvenir.",
];
const awards = (id: number) => (id % 2 ? marks[(id - 1) / 2] : bottles[id / 2]);
function List({ p, id }: { p: Profile; id: number }) {
  return (
    <div className="tasks">
      {goals(p, id).map((g) => (
        <div key={g.label} className={g.done ? "checked" : ""}>
          <span>{g.done && <Check size={14} />}</span>
          {g.label}
        </div>
      ))}
    </div>
  );
}
function Prize({ id }: { id: number }) {
  return (
    <div className="qpay">
      <Sparkles size={18} />
      <b>+{quests[id].xp} XP</b>
      <span>{awards(id)}</span>
    </div>
  );
}
export function Dialogue({ p, n, close, apply, go }: Props & { n: number }) {
  const [id, choose] = useState(current(p, n)),
    [hint, ask] = useState(false),
    [paid, claim] = useState(false);
  const q = quests[id],
    state = p.journal.missions[id],
    ok = ready(p, id),
    obj = objective(p, id);
  return (
    <Sheet title={names[n]} close={close} style="talk">
      <div className={"story art" + n}>
        <Figure k={19 + n} />
        <div>
          <small>{job[n]}</small>
          <p>
            {state === 2
              ? paid
                ? q.end
                : thanks[n]
              : hint
                ? q.hint
                : state && ok
                  ? "Tu as réussi, " + p.name + " ! Viens chercher ta récompense."
                  : q.story}
          </p>
        </div>
      </div>
      <div className="taskTitle">
        <ScrollText />
        <h3>{q.title}</h3>
        {state === 2 && <Check />}
      </div>
      {state !== 2 && <List p={p} id={id} />}
      <Prize id={id} />
      <footer>
        {state === 2 ? (
          <>
            {id % 2 === 0 && (
              <button
                className="primary"
                onClick={() => {
                  choose(id + 1);
                  ask(false);
                  claim(false);
                }}
              >
                Quête suivante
              </button>
            )}
            <button className="secondary" onClick={close}>
              Au revoir
            </button>
          </>
        ) : (
          <>
            <button className="secondary" onClick={() => ask(!hint)}>
              <MessageCircle />
              {hint ? "Revenir" : "Un conseil ?"}
            </button>
            {!state ? (
              <button
                className="primary"
                onClick={() => {
                  apply({ id, type: "talk" });
                  ask(false);
                }}
              >
                Accepter la quête
              </button>
            ) : ok ? (
              <button
                className="primary"
                onClick={() => {
                  apply({ id, type: "talk" });
                  claim(true);
                }}
              >
                Recevoir la récompense
              </button>
            ) : (
              <button className="primary" onClick={() => go(obj.target)}>
                <Footprints />
                Rejoindre l’objectif
              </button>
            )}
          </>
        )}
      </footer>
    </Sheet>
  );
}
export function Journal({ p, close, go, apply }: Props) {
  const j = p.journal,
    [id, pick] = useState(j.track),
    q = quests[id],
    n = Math.floor(id / 2),
    state = j.missions[id],
    locked = current(p, n) < id;
  const obj = objective(p, locked ? id - 1 : id);
  return (
    <Sheet title="Journal de quêtes" close={close} style="journal">
      <div className="journals">
        <div className="scrolls">
          {quests.map((a, i) => {
            const blocked = current(p, Math.floor(i / 2)) < i;
            return (
              <button key={i} aria-pressed={i === id} onClick={() => pick(i)}>
                <span>{j.missions[i] === 2 ? <Check /> : blocked ? <LockKeyhole /> : i + 1}</span>
                <div>
                  <b>{a.title}</b>
                  <small>
                    {names[Math.floor(i / 2)]} ·{" "}
                    {j.missions[i] === 2
                      ? "Terminée"
                      : blocked
                        ? "Verrouillée"
                        : j.missions[i]
                          ? ready(p, i)
                            ? "À rendre"
                            : "En cours"
                          : "Disponible"}
                  </small>
                </div>
              </button>
            );
          })}
        </div>
        <div className="questInfo">
          <div className={"story art" + n}>
            <Figure k={19 + n} />
            <div>
              <small>{names[n]}</small>
              <h3>{q.title}</h3>
            </div>
          </div>
          <p>
            {state === 2
              ? q.end
              : locked
                ? "Termine d’abord « " + quests[id - 1].title + " » pour débloquer cette mission."
                : q.hint}
          </p>
          <List p={p} id={id} />
          <Prize id={id} />
          {state !== 2 && (
            <button
              className="primary full"
              onClick={() => {
                apply({ type: "track", id: locked ? id - 1 : id });
                go(obj.target);
              }}
            >
              <Footprints />
              {obj.label}
            </button>
          )}
        </div>
      </div>
      <p className="fine">
        {j.missions.filter((m) => m === 2).length} / 6 quêtes terminées · Les récoltes et victoires passées
        comptent.
      </p>
    </Sheet>
  );
}
export function Stock({ p, apply, close, bag }: Omit<Props, "go"> & { bag: () => void }) {
  const j = p.journal;
  return (
    <Sheet title="Provisions" close={close} style="stock">
      <p>
        Deux ressources donnent une fiole. La fiole sélectionnée sera consommée au début du prochain combat
        contre un monstre.
      </p>
      {nodes.map((Icon, i) => (
        <div className={"mix tint" + i} key={i}>
          <div className="ingredient">
            <Icon />
            <div>
              <b>{flora[i]}</b>
              <small>En réserve · {j.stock[i]}</small>
            </div>
            <button
              className="secondary"
              disabled={j.stock[i] < 2}
              aria-label={"Préparer " + bottles[i]}
              onClick={() => apply({ type: "brew", id: i })}
            >
              Préparer
            </button>
          </div>
          <div className="ingredient">
            <FlaskConical />
            <div>
              <b>
                {bottles[i]} × {j.stock[i + 3]}
              </b>
              <small>{effects[i]}</small>
            </div>
            <button
              className={j.drink === i ? "secondary" : "primary"}
              disabled={!j.stock[i + 3]}
              aria-label={(j.drink === i ? "Ranger " : "Utiliser ") + bottles[i]}
              onClick={() => apply({ type: "select", id: i })}
            >
              {j.drink === i ? "Ranger" : "Utiliser"}
            </button>
          </div>
        </div>
      ))}
      <div className="engrave">
        <h3>Gravures de quête</h3>
        {marks.map((m, i) => (
          <small key={i}>
            {j.missions[2 * i + 1] === 2 ? <Check /> : <LockKeyhole />}
            {m} · {names[i]}
          </small>
        ))}
      </div>
      <p className="fine">
        Les gravures restent actives dès que l’emplacement est équipé. Les monstres du Val donnent aussi des
        ressources.
      </p>
      <footer>
        <button className="secondary" onClick={bag}>
          <Backpack />
          Équipement
        </button>
        <button className="primary" onClick={close}>
          Fermer
        </button>
      </footer>
    </Sheet>
  );
}

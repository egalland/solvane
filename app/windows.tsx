import { tracks, toggleMix, type Playback } from "@/lib/music";
import { beasts, xpWild, drop, flora } from "@/lib/vale";
import { ranks } from "./world";
import { useState } from "react";
import {
  Check,
  Copy,
  Shuffle,
  Swords,
  Heart,
  UserRoundPlus,
  Gamepad2,
  Users,
  BookOpen,
  MousePointer2,
  Footprints,
  Zap,
  Target,
  Volume2,
  Music2,
  Sparkles,
  Tags,
} from "lucide-react";
import { KINDS, HEROES, spellInfo } from "@/lib/battle";
import { bonuses } from "@/lib/adventure";
import type { World, Player } from "@/lib/online";
import {
  Sheet,
  Info,
  Face,
  Figure,
  SymbolArt,
  people,
  lv,
  type Look,
  type Profile,
  type Settings,
} from "./art";

type Exit = { close: () => void };
const colors = ["#f1bc53", "#6ebc5c", "#47c4cc", "#607ce8", "#b067e2", "#e95881"];
const names = [
  "Lior",
  "Néva",
  "Erynn",
  "Hylas",
  "Cendre",
  "Elior",
  "Yuzu",
  "Orage",
  "Nox",
  "Sève",
  "Kaori",
  "Nolan",
  "Alyx",
  "Rox",
  "Fougère",
];
export function Creator({
  base,
  guest,
  save,
  close,
}: Exit & { base: Look; guest: boolean; save: (a: Look) => void }) {
  const [a, set] = useState({ ...base }),
    [i, pick] = useState(0);
  const k = KINDS[a.cls];
  const name = a.name.trim();
  return (
    <Sheet title={guest ? "Second joueur" : "Créer mon personnage"} close={close} style="wide">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name) save({ ...a, name });
        }}
      >
        <div className="build">
          <div className="showcase">
            <div className="podium" />
            <Figure k={a.cls} h={a.hue} />
            <b>{people[a.cls]}</b>
          </div>
          <div className="construct">
            <label htmlFor="nick">Nom du héros</label>
            <div className="input">
              <input
                id="nick"
                maxLength={16}
                required
                value={a.name}
                autoComplete="off"
                onChange={(e) =>
                  set({ ...a, name: e.target.value.replace(/[^\p{L}\p{M}\p{N} ’'_-]/gu, "") })
                }
              />
              <button
                type="button"
                className="circle"
                aria-label="Nom aléatoire"
                onClick={() => set({ ...a, name: names[Math.floor(Math.random() * names.length)] })}
              >
                <Shuffle size={17} />
              </button>
            </div>
            <h4>Peuple et classe</h4>
            <div className="classes">
              {HEROES.map((j) => (
                <button
                  type="button"
                  key={j}
                  className={a.cls === j ? "sel" : ""}
                  aria-label={KINDS[j].name}
                  aria-pressed={a.cls === j}
                  title={KINDS[j].name + " · " + people[j]}
                  onClick={() => {
                    set({ ...a, cls: j });
                    pick(0);
                  }}
                >
                  <Face k={j} />
                  <small>{KINDS[j].name}</small>
                </button>
              ))}
            </div>
            <div className="subhead">
              <h3>{k.name}</h3>
              <span>{k.role}</span>
              <strong>
                <Heart size={14} fill="currentColor" />
                {k.hp}
              </strong>
            </div>
            <p>{k.desc}</p>
            <h4>Palette</h4>
            <div className="tints">
              {colors.map((c, j) => (
                <button
                  type="button"
                  key={j}
                  style={{ background: c }}
                  aria-label={j ? "Teinte " + j : "Couleurs originales"}
                  onClick={() => set({ ...a, hue: 60 * j })}
                  className={a.hue === 60 * j ? "sel" : ""}
                >
                  {a.hue === 60 * j && <Check size={18} />}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="known">
          <div>
            {k.spells.map((s, j) => (
              <button
                className={"spell " + (i === j ? "on" : "")}
                type="button"
                key={j}
                onClick={() => pick(j)}
                aria-label={s.name}
              >
                <SymbolArt k={a.cls} i={j} />
              </button>
            ))}
          </div>
          <div className="summary">
            <Info s={k.spells[i]} />
          </div>
        </div>
        <footer>
          <button className="primary" type="submit" disabled={!name}>
            {guest ? (
              <>
                <Swords />
                Lancer le duel
              </>
            ) : (
              <>
                <Check size={19} />
                Valider mon héros
              </>
            )}
          </button>
        </footer>
      </form>
    </Sheet>
  );
}
export function Duel({
  close,
  world,
  online,
  local,
  challenge,
}: Exit & { world: World | null; online: boolean; local: () => void; challenge: (p: Player) => void }) {
  const [copied, mark] = useState(false),
    [manual, show] = useState(false);
  const peers = world?.players ?? [];
  return (
    <Sheet title="Défier un joueur" close={close}>
      <div className="intro">
        <Users />
        <h3>Dans le Val</h3>
        <span className="count">{online ? peers.length : "Hors ligne"}</span>
      </div>
      {!online ? (
        <p>Connexion au serveur en cours. Tu peux déjà jouer à deux sur cet écran.</p>
      ) : !peers.length ? (
        <p>Tu es seul dans le Val. Un ami qui a accès au site peut te rejoindre en ouvrant le même lien.</p>
      ) : (
        <div className="roster">
          {peers.map((p) => (
            <div className="row" key={p.id}>
              <Face k={p.cls} h={p.hue} />
              <div>
                <b>{p.name}</b>
                <small>
                  {KINDS[p.cls].name} · Niv. {p.level}
                </small>
              </div>
              <button className="primary" disabled={p.busy} onClick={() => challenge(p)}>
                {p.busy ? "Occupé" : "Défier"}
              </button>
            </div>
          ))}
        </div>
      )}
      <button
        className="secondary full"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(location.origin + "/");
            mark(true);
          } catch {
            show(true);
          }
        }}
      >
        {copied ? <Check /> : <Copy size={18} />}
        {copied ? "Lien copié" : "Copier le lien du jeu"}
      </button>
      {manual && (
        <input
          aria-label="Lien du jeu"
          readOnly
          value={location.origin + "/"}
          onFocus={(e) => e.target.select()}
        />
      )}
      <p className="note">
        Le lien ne donne pas accès à un site privé. Tu peux aussi ouvrir un second onglet pour tester le
        mode en ligne.
      </p>
      <p className="note">
        Le second joueur commence avec 10 points de bouclier. Le niveau et les objets ne donnent aucun bonus
        en duel.
      </p>
      <div className="intro line">
        <Gamepad2 />
        <h3>Sur le même écran</h3>
      </div>
      <p>Choisissez vos héros et jouez à tour de rôle, sans limite de temps.</p>
      <button className="primary full" onClick={local}>
        <UserRoundPlus size={19} />
        Créer le second joueur
      </button>
    </Sheet>
  );
}
export function Monsters({
  profile,
  choice,
  choose,
  play,
  close,
}: Exit & { profile: Profile; choice: number; choose: (k: number) => void; play: (k: number) => void }) {
  const k = KINDS[choice],
    n = beasts.indexOf(choice),
    wins = [...profile.wins, ...profile.journal.hunts];
  return (
    <Sheet title="Bestiaire" close={close}>
      <div className="monsters">
        {beasts
          .map((i) => KINDS[i])
          .map((m, i) => (
            <button
              className={choice === beasts[i] ? "sel" : ""}
              aria-label={m.name}
              key={i}
              onClick={() => choose(beasts[i])}
            >
              <Figure k={beasts[i]} />
              {wins[i] > 0 && <Check />}
            </button>
          ))}
      </div>
      <div className="subhead">
        <h3>{k.name}</h3>
        <span>Niv. {ranks[n]}</span>
        <strong>
          <Heart size={15} fill="currentColor" />
          {k.hp} PV
        </strong>
      </div>
      <p>{k.desc}</p>
      <small>Butin · {flora[drop(choice)]}</small>
      <div className="previewStats">
        <span>{k.role}</span>
        <span>+{xpWild[n]} XP</span>
        <span>
          {wins[n]} victoire{wins[n] > 1 ? "s" : ""}
        </span>
      </div>
      <footer>
        <button className="primary full" onClick={() => play(choice)}>
          <Swords />
          Attaquer {k.name}
        </button>
      </footer>
    </Sheet>
  );
}
export function Grimoire({
  p,
  index,
  pick,
  close,
}: Exit & { p: Profile; index: number; pick: (i: number) => void }) {
  const k = KINDS[p.cls];
  return (
    <Sheet title="Grimoire" close={close}>
      <div className="row">
        <Face k={p.cls} h={p.hue} />
        <div>
          <b>
            {p.name} · Niv. {lv(p.xp)}
          </b>
          <small>
            {people[p.cls]} · {k.name} · {p.xp % 100} / 100 XP
          </small>
        </div>
      </div>
      <p className="note">
        Dégâts indiqués avec ton équipement. En duel, les valeurs de base s’appliquent.
      </p>
      <div className="spellbook">
        {k.spells.map((s, i) => (
          <button className={i === index ? "reading" : ""} key={i} onClick={() => pick(i)}>
            <SymbolArt k={p.cls} i={i} />
            <div className="summary">
              <Info s={spellInfo(s, bonuses(p).damage)} />
            </div>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
export function Options({
  track,
  audio,
  prefs,
  change,
  close,
  help,
}: Exit & {
  track: number;
  audio: Playback;
  prefs: Settings;
  change: (p: Settings) => void;
  help: () => void;
}) {
  return (
    <Sheet title="Réglages" close={close}>
      <div className="songBox">
        <button
          className="switch"
          role="switch"
          aria-label="Musique"
          aria-checked={prefs.music}
          onClick={() => change(toggleMix(prefs))}
        >
          <Music2 />
          <span>
            Musique<small>{tracks[track].title}</small>
          </span>
          <i />
        </button>
        <label className="songVolume">
          Volume
          <input
            aria-label="Volume de la musique"
            min="0"
            max="100"
            step="1"
            type="range"
            value={prefs.volume}
            onChange={(e) => {
              const volume = Number(e.currentTarget.value);
              change({ ...prefs, volume, music: volume > 0 });
            }}
          />
          <output>{prefs.volume} %</output>
        </label>
        {audio === "error" && (
          <small role="alert">Musique indisponible. Coupe-la puis réactive-la pour réessayer.</small>
        )}
      </div>
      <div className="songBox">
        <button
          className="switch"
          role="switch"
          aria-label="Effets sonores"
          aria-checked={prefs.noise}
          onClick={() =>
            change({ ...prefs, noise: !prefs.noise, effectsVolume: prefs.effectsVolume || 55 })
          }
        >
          <Volume2 />
          <span>
            Effets sonores<small>Pas, sorts, monstres et émotes</small>
          </span>
          <i />
        </button>
        <label className="songVolume">
          Volume
          <input
            aria-label="Volume des effets sonores"
            type="range"
            min="0"
            max="100"
            step="1"
            value={prefs.effectsVolume}
            onChange={(e) => {
              const effectsVolume = Number(e.currentTarget.value);
              change({ ...prefs, effectsVolume, noise: effectsVolume > 0 });
            }}
          />
          <output>{prefs.effectsVolume} %</output>
        </label>
      </div>
      {(
        [
          ["fx", "Animations et particules", Sparkles],
          ["tags", "Noms des monstres", Tags],
        ] as const
      ).map(([field, text, Icon]) => (
        <button
          key={field}
          role="switch"
          aria-checked={prefs[field]}
          className="switch"
          onClick={() => change({ ...prefs, [field]: !prefs[field] })}
        >
          <Icon />
          {text}
          <i />
        </button>
      ))}
      <footer>
        <button className="secondary full" onClick={help}>
          <BookOpen size={18} />
          Comment jouer
        </button>
      </footer>
    </Sheet>
  );
}
export function Help({ close }: Exit) {
  return (
    <Sheet title="Guide de Solvane" close={close}>
      <div className="guide">
        <p>
          <MousePointer2 />
          <b>Explore.</b> Clique au sol, sur la mini-carte ou utilise les flèches et ZQSD. Touche ton
          portrait pour créer ton héros. M ouvre la carte, L le journal, R les provisions. La touche I ouvre
          le sac, J les donjons et E les émotes.
        </p>
        <p>
          <Swords />
          <b>Accepte une quête.</b> Parle à Sauge au bourg, à Ornik dans les cols ou à Yara près de la
          forge. Le bouton avec les empreintes te guide vers l’objectif. Reviens voir le personnage pour
          récupérer ton gain.
        </p>
        <p>
          <Heart />
          <b>Prépare tes fioles.</b> Ramasse les ressources brillantes au sol ou gagne-les contre les
          monstres du Val. Dans le sac, ouvre Provisions, prépare une fiole puis choisis Utiliser. Elle
          servira au prochain combat en solo.
        </p>
        <p>
          <Swords />
          <b>Pars en donjon.</b> Explore trois salles et équipe tes trouvailles dans le sac. Chaque victoire
          valide une salle. Tu peux reprendre la suivante après une pause ou une défaite.
        </p>
        <p>
          <Heart />
          <b>Équipe-toi.</b> Chaque niveau apporte 1 PV jusqu’au niveau 21. Les bonus de niveau et
          d’équipement s’appliquent uniquement contre les monstres.
        </p>
        <p>
          <Swords />
          <b>Choisis un combat.</b> Touche un monstre ou défie un joueur. En ligne, chaque tour dure 60
          secondes. Si le temps est écoulé, le joueur actif perd le duel.
        </p>
        <p>
          <Footprints />
          <b>Déplace-toi.</b> Chaque case verte coûte 1 PM. Les rochers bloquent le passage et la ligne de
          vue de la plupart des sorts.
        </p>
        <p>
          <Zap />
          <b>Lance un sort.</b> Clique sur son icône ou utilise les touches 1 à 5. Vise la cible indiquée ou
          ton propre héros pour un bonus. Échap annule la sélection.
        </p>
        <p>
          <Target />
          <b>Remporte le duel.</b> Réduis les PV adverses à zéro. Espace termine ton tour. Tes PA et PM
          reviennent au tour suivant. Le niveau récompense les victoires sans donner d’avantage en duel.
        </p>
      </div>
      <button className="primary full" onClick={close}>
        Jouer
      </button>
    </Sheet>
  );
}

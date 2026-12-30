"use client";

/**
 * The home page town ("/", redesign 2026-12-17): game-style loading screen,
 * full-screen canvas town with hero select, grid walk, RPG text-box dialog,
 * wandering Jai NPC with a name tag, cats, Thai name boards, a guide panel
 * (what each building is for, auto-walk there, contact link),
 * day/evening/night tint and snow. A building's door opens its content
 * window through `onOpenSection`; the page owns those windows and the
 * "อ่านแบบรายการ" list view.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { playsByTouch } from "./playsByTouch";
import { drawsOnCpu } from "./cpuCanvas";
import { useTownTheme } from "./useTownTheme";
import { TownDialogText, createShownStore, type ShownStore } from "./TownDialogText";
import styles from "./TownScene.module.css";
import { resolveFastworkCta } from "@/lib/cta";
import { captureFocus, isTopModal, restoreFocus, trapTabKey } from "@/lib/focusTrap";
import { ModalShell } from "@/components/ModalShell";
import { PixelIcon } from "@/components/PixelIcon";
import { BADGE, BADGE_DELAY_MS, FIGHT_TEXT, JAI_COFFEE_LINE, JAI_WIN_TAG } from "@/town/bugHunt/questCopy";
import {
  BUG_HUNT_KEY,
  FAST_SECONDS,
  FIGHT_SLOW,
  bossLeftPercent,
  hitCause,
  parseRecords,
  starCount,
  starRow,
  starsOf,
  withRun,
  type BossRun,
  type BugHuntRecords,
  type HitCause,
  DEFEAT_TIPS,
} from "@/town/bugHunt/questRun";
import { CAT_FLEE_SPEED, CAT_SCARED_SECONDS, catFleeDir } from "@/town/bugHunt/catFlee";
import { fightDiag } from "@/town/bugHunt/diag";
import { DRILL_KEY, DRILL_TEXT, newDrill, type DrillTarget } from "@/town/bugHunt/lesson";
import { questActive, questFighting, questFrozen, questNext, type QuestPhase } from "@/town/bugHunt/questState";
import {
  COFFEE_AFTER_BEAT,
  COFFEE_ARRIVE_BEAT,
  COFFEE_FLY_SECONDS,
  COFFEE_RUN_SECONDS,
  COFFEE_RUN_SPEED,
  coffeeDue,
  healHeart,
  DASH_COOLDOWN,
  DASH_IFRAMES,
  HEARTS_MAX,
  DASH_SPEED,
  DASH_TILES,
  canDash,
  chargeMove,
  pendingChargeAction,
  releaseDuringDash,
  HIT_INVULN,
  heroRecoil,
  recoilSign,
  grantSafety,
  isDefeated,
  newHearts,
  takeHit,
  type ChargeMove,
  type DashTick,
  type Hearts,
} from "@/town/bugHunt/combat";
import {
  CLASS_STATS,
  DODGE_COOLDOWN,
  DODGE_IFRAMES,
  DODGE_SPEED,
  DODGE_TILES,
  SLOWMO_SECONDS,
  absorbHit,
  canAttackAs,
  canDodge,
  chargeRatioAs,
  isPerfectDodge,
  newGuard,
  SHIELD_MAX,
  regenGuard,
  releaseKindAs,
  rollAngle,
  timeScale,
  type Guard,
  type HitSource,
  type Threat,
} from "@/town/bugHunt/classKit";
import {
  BEAT_COOLDOWN,
  BEAT_DAMAGE,
  NINE_PUSH_RADIUS,
  NINE_PUSH_TILES,
  NINE_SAFE,
  NINE_TEXT,
  SHAKE_SECONDS,
  STAMPEDE_HIT_AT,
  STAMPEDE_SECONDS,
  catPoseCol,
  nextBeat,
  nineLives,
  stampedeAt,
  type Beat,
} from "@/town/bugHunt/catKit";
import {
  BANNER_WARNING,
  BOSS_HP_FOR,
  DAMAGE,
  INTRO_AGAIN_SECONDS,
  INTRO_SECONDS,
  JAI_BEATS,
  addPopup,
  bossHarmful,
  damageTiles,
  jaiBossTip,
  pushBugs,
  spawning,
  startBossAgain,
  startWave1,
  stepWorld,
  type BossMode,
  type QuestWorld,
} from "@/town/bugHunt/enemies";
import { bossRemainsBase, drawBossRemains, drawEdgeArrows, drawQuestOverlay, drawQuestUnderlay, enemyDrawables } from "@/town/bugHunt/enemyArt";
import {
  CLASS_FX,
  GHOST_SECONDS,
  HITSTOP,
  SHAKE,
  addGhost,
  addShake,
  addSparks,
  blockedSparks,
  chargeMotes,
  crashDebris,
  deathPop,
  enemyColors,
  explosion,
  hitSparks,
  hitStop,
  newFx,
  nineLivesRings,
  shakeOffset,
  shiftRings,
  smallExplosion,
  squash,
  startBossDeath,
  stepBossDeath,
  stepFx,
  stopped,
  type FxState,
  type SquashKind,
} from "@/town/bugHunt/fx";
import { aimVector, dir8Toward, fireballBlast, fireballStop, lockTarget, swordPoints, unitDir } from "@/town/bugHunt/lockOn";
import { drawArrowTrail, drawChargeAura, drawCoffeeCup, drawFxAir, drawFxGround, drawPointArrow, drawSlash, drawWaveTrail } from "@/town/bugHunt/fxArt";
import {
  JAI_QUEST_SPEED,
  JAI_REACTION_SECONDS,
  JAI_THINK_SECONDS,
  dashLane,
  jaiNeedsMove,
  jaiReactionPose,
  jaiSafeDistance,
  pickJaiSpot,
  type JaiReaction,
} from "@/town/bugHunt/jaiQuest";

/** Tiles of forest repeated below the map when a fight's camera passes its edge. */
const FOREST_ROWS = 2;

/** The map's last rows with nobody in them, for the ground past its edge. */
function forestStrip(art: TownArt, ground: HTMLCanvasElement, season: Season, time: TimeOfDay): HTMLCanvasElement {
  const strip = document.createElement("canvas");
  strip.width = TOWN_COLS * TOWN_TILE;
  strip.height = FOREST_ROWS * TOWN_TILE;
  const ctx = strip.getContext("2d", { willReadFrequently: true });
  if (!ctx) return strip;
  const y = (TOWN_ROWS - FOREST_ROWS) * TOWN_TILE;
  ctx.translate(0, -y);
  drawTownScene(ctx, {
    art,
    ground,
    season,
    tint: tintFor(time),
    clock: 0,
    reduced: true,
    actors: [],
    snow: [],
    view: { x: 0, y, w: strip.width, h: strip.height },
    labelFont: null,
    labelUnit: 1,
  });
  return strip;
}

// The quest bar loads only once a quest starts (BUG_HUNT_QUEST.md section 3).
const QuestBar = dynamic(() => import("./QuestBar"), { ssr: false });
const StampBook = dynamic(() => import("./StampBook"), { ssr: false });
const QuestBook = dynamic(() => import("./QuestBook"), { ssr: false });
const FishBook = dynamic(() => import("./FishBook"), { ssr: false });
const FishingHost = dynamic(() => import("./games/FishingHost"), { ssr: false });
import { readFishBook, readKeep, resetFishStore, saveKeep } from "./fishStore";
const HonoraryCard = dynamic(() => import("./HonoraryCard"), { ssr: false });
const FestivalScene = dynamic(() => import("./FestivalScene"), { ssr: false });
const LanternScene = dynamic(() => import("./LanternScene"), { ssr: false });
const LanternPoster = dynamic(() => import("./LanternPoster"), { ssr: false });
const RewardReveal = dynamic(() => import("./RewardReveal"), { ssr: false });
const QuestDrill = dynamic(() => import("./QuestDrill"), { ssr: false });
import { useLanternQuest } from "./useLanternQuest";
import {
  JAI_START,
  JAI_WANDER_ZONE,
  TOWN_BUILDINGS,
  TOWN_COLS,
  TOWN_FISH_TANK,
  TOWN_FOUNTAIN,
  TOWN_GUIDE,
  TOWN_ROWS,
  TOWN_SPAWN,
  TOWN_TILE,
  QUEST_BOARD_GUIDE_ID,
  GALLERY_BUILDING_ID,
  doorApproach,
  type TilePoint,
  type TownBuilding,
  type TownSectionId,
} from "@/town/townMap";
import { TAP_MAX_MS, drawTapMarker, isTap, nearestFree, onTouchPad, standFor, tapToTile, townTap, type TapPoint } from "@/town/tapAct";
import { TAROT_ROOM_ID, isInteriorId } from "@/town/interiors";
import { DOOR_OPEN_SECONDS, DOOR_WALK_SECONDS, doorEntry, doorExit, irisRadius } from "@/town/galleryMap";
import { drawIris, drawOpenDoor } from "@/town/galleryRenderer";
import {
  ATTACK_MOVE_FACTOR,
  DIR8_VEC,
  boxBlocked,
  createFreeHero,
  dashStep,
  dir8FromVector,
  heroTile,
  heroTiles,
  heroWalker,
  inputFromKeys,
  steerToward,
  stepFreeHero,
  type Dir8,
  type FreeHero,
} from "@/town/freeMove";
import {
  actionTarget,
  followPath,
  catIndexAll,
  CAT_WANDER,
  cameraFor,
  canvasPixelRatio,
  padCameraBias,
  pierCameraLift,
  townPixelScale,
  createWalker,
  doorZone,
  faceToward,
  findInteraction,
  findNearby,
  findPath,
  frameSeconds,
  guideGoal,
  isIPad,
  makeBlocked,
  nameTagShown,
  occupiedTiles,
  solidTiles,
  parseTownDebug,
  rushSpot,
  stepWalker,
  stepWander,
  tintFor,
  walkerPosition,
  type Dir,
  type InteractionTarget,
  type Season,
  type TimeOfDay,
  type WanderState,
  type Walker,
} from "@/town/townLogic";
import {
  ATTACK_SFX,
  MUSIC_STORAGE_KEY,
  SOUND_STORAGE_KEY,
  TINK_MIN_GAP,
  isBlipUnit,
  soundOnFromStorage,
  soundStorageValue,
  townAudio,
  typeStops,
  unitDelay,
} from "@/town/townSound";
import { musicFor } from "@/town/townMusic";
import {
  createSnow,
  drawActorOnly,
  drawTownScene,
  labelUnitFor,
  labelFamily,
  prerenderGround,
  stepSnow,
  type Shot,
  type SpriteActor,
} from "@/town/townRenderer";
import { CAT_ZONE } from "@/town/townAnchors";
import { AUTO_WALK_TAG, HERO_CHOICES, JAI_NAME_TAG, JAI_SPRITE, TOWN_CATS, heroOpen, stepHero, type CatCoat } from "@/town/townCast";
import { FOLK, folkSprite, folkTiles, newFolk, stepFolk, type FolkId } from "@/town/folk";
import { chatBubbles, eventFromSearch, newEvents, stepEvents, type EventsState } from "@/town/townEvents";
import { drawBirds, drawBirdShadows, drawBubble, drawButterfly } from "@/town/eventArt";
import { acceptChoices, lanternCopy, nicknameCopy, questCopy } from "@/data/lanternQuest";
import { FLOWER_SPOTS, INVITE_SPOTS, NEW_QUEST, landQuestFish, lightLanterns, markRevealed, pickFlower, questStatus, setOutfit, takeInvite } from "@/town/lanternQuest";
import { newRunaways, stepRunaways, type Runaways } from "@/town/runaway";
import { lurePaws, newThief, pawTrail, peekLevel, stepThief, type ThiefState } from "@/town/catThief";
import { activeLures } from "@/town/questLures";
import { drawPaws, questExtras } from "@/town/questArt";
import { heroSprite } from "@/town/festivalOutfit";
import { drawHandLantern, handLanternAt } from "@/town/handLantern";
import { lanternGlow } from "@/town/lanternDecor";
import { bestStars, hasRareFish, nicknameOf, partnerKnown } from "@/town/wanted";
import { NEW_FISH_BOOK, type FishBook as FishBookData, type FishTrip } from "@/town/games/fishing/fish";
import { CATS, NEW_KEEP, feedCat, isFriend, type FishKeep } from "@/town/games/fishing/keep";
import { FISH_BOOK_TEXT, feedLine } from "@/town/games/fishing/text";
import { answerNo, answerYes, talkWith, type Ask, type QuestGoal } from "@/town/questTalk";
import { loadTownArt, type TownArt } from "@/town/townArt";
import {
  ATTACKS,
  JAI_NO_CAT,
  JAI_OUCH,
  OUCH_SECONDS,
  attackArrival,
  attackTiles,
  attackPoseCol,
  planAttack,
  projectileDistance,
  type HeroClass,
} from "@/town/townAttack";
import { BUG_HUNT_OFFER, DECOR_LINES, JAI_RANDOM_LINES, actionPrompt, pickJaiLine, promptFor } from "@/town/townDialog";
import TownLoading from "./TownLoading";
import Festival from "./Festival";
import LazyBoundary from "./LazyBoundary";
import TouchControls, { type CombatStatus } from "./TouchControls";
import { jaiWelcome, techCv } from "@/data/portfolio";
import {
  afterTownLine,
  nextPickerPage,
  onEnterTown,
  pickerChoices,
  shouldStartWelcome,
  townChoices,
  type WelcomeChoiceId,
} from "@/town/townWelcome";
import {
  BEST_KEY,
  parseRod,
  parseSlow,
  ROD_KEY,
  ROOM_INTRO_KEY,
  SLOW_KEY,
  TAUGHT_KEY,
  STAMP_KEY,
  TOWN_RETURN_STYLE_ID,
  TOWN_SAVE_KEY,
  heroIndexOf,
  parseTownSave,
  townSaveValue,
} from "@/town/townSave";
import { ROD_ITEM, drawRodItem } from "@/town/rodArt";
import { bookCopy, festivalCopy } from "@/data/stampBook";
import { questBookReadyBanner } from "@/town/questBook";
import { KeepWords } from "@/components/KeepWords";
import { followHero } from "@/town/catFollow";
import { BOOK_KEY, NEW_BOOK, STAMP_PLACES, earnedPlaces, hasGift, parseBook, stampsForReview, toPress, townWeather, type BookSave, type StampPlace } from "@/town/stampBook";
import { isShortcut, townKey } from "@/town/townKeys";

/**
 * The art stays loaded for the whole visit, so coming back to the town from
 * another page (Owner, 2026-12-17: "กดกลับเมือง ... ไม่ต้องโหลดดิ้ง") draws
 * it at once.
 */
let artCache: TownArt | null = null;
let artPromise: Promise<TownArt> | null = null;
function loadTownArtOnce(): Promise<TownArt> {
  artPromise ??= loadTownArt().then(
    (a) => (artCache = a),
    (err) => {
      artPromise = null;
      throw err;
    },
  );
  return artPromise;
}

/** The stamps on this device and what the book remembers; `?stamps=4` stands in for them in a review. */
function readBook(): { earned: StampPlace[]; book: BookSave; review: boolean } {
  const review = stampsForReview(window.location.search);
  try {
    const { localStorage: kept } = window;
    const book = parseBook(kept.getItem(BOOK_KEY));
    return { earned: review ?? earnedPlaces(kept.getItem(STAMP_KEY), kept.getItem(BUG_HUNT_KEY)), book, review: review !== null };
  } catch {
    return { earned: review ?? [], book: NEW_BOOK, review: review !== null };
  }
}

function readTownSave() {
  try {
    return parseTownSave(window.localStorage.getItem(TOWN_SAVE_KEY));
  } catch {
    return null;
  }
}

type DialogChoice = { id: "more" | "close" | "quest-yes" | "quest-teach" | "talk-next" | "talk-yes" | "talk-no" | "cat-feed" | WelcomeChoiceId; label: string };

interface TownAutoWalk {
  goal: QuestGoal;
  buildingId?: string;
  path: TilePoint[];
  stuck: number;
  retried?: boolean;
  then?: InteractionTarget;
  byTap?: boolean;
  tries?: number;
}

function sameTarget(a: InteractionTarget, b: InteractionTarget | null): boolean {
  if (!b || a.kind !== b.kind) return false;
  if (a.kind === "building" && b.kind === "building") return a.building.id === b.building.id;
  if (a.kind === "cat" && b.kind === "cat") return a.index === b.index;
  if (a.kind === "folk" && b.kind === "folk") return a.index === b.index;
  return true;
}

const FOUNTAIN_TILES: readonly TilePoint[] = Array.from({ length: TOWN_FOUNTAIN.h }, (_, dy) =>
  Array.from({ length: TOWN_FOUNTAIN.w }, (_, dx) => ({ x: TOWN_FOUNTAIN.x + dx, y: TOWN_FOUNTAIN.y + dy })),
).flat();

const TANK_TILES: readonly TilePoint[] = Array.from({ length: TOWN_FISH_TANK.w }, (_, dx) => ({
  x: TOWN_FISH_TANK.x + dx,
  y: TOWN_FISH_TANK.y,
}));

/** How long a dust puff behind Jai's dash lasts, in ms. */
const DUST_MS = 300;

interface CatState {
  wander: WanderState;
  /** Scene time (ms) until which the cat shows its "!" after a bug came near. */
  scaredUntil?: number;
}

/** The ginger cat (`TOWN_CATS[0]`) is the one that follows. */
const FOLLOWER = 0;
const catFollows = ({ earned, book }: { earned: readonly StampPlace[]; book: BookSave }): boolean => hasGift(earned.length, "cat") && !book.catHome;

function catTiles(cats: readonly CatState[]) {
  return solidTiles(cats.map((c) => c.wander.walker));
}

type DialogAsk = Ask | "pond" | "rod" | "cast";

interface DialogState {
  speaker: string;
  text: string;
  isJai: boolean;
  choices: DialogChoice[];
  /** Jai's welcome box: the hero-select pages or the in-town line (townWelcome.ts). */
  welcome?: "picker" | "town";
  /** The Bug Hunt offer at the notice board: closing it means "no". */
  quest?: boolean;
  /** Hero-select page index. */
  page?: number;
  /** Jai's coffee line in the cutscene: closing it sends the cup flying. */
  coffee?: boolean;
  /** Index into FOLK while talking to a townsperson (keeps them paused). */
  folk?: number;
  /** Remaining pages of a multi-page quest dialog. */
  rest?: readonly string[];
  /** Question asked on the last page of a quest dialog. */
  ask?: DialogAsk;
  /** Cat coat when offering to feed a cat. */
  cat?: CatCoat;
  /** Optional item card shown above the dialog box. */
  item?: "rod";
}

const TIME_LABEL: Record<TimeOfDay, string> = { dawn: "รุ่งเช้า", day: "กลางวัน", evening: "เย็น", night: "กลางคืน" };
const SEASON_LABEL: Record<Season, string> = { spring: "ใบไม้ผลิ", summer: "ฤดูร้อน", autumn: "ใบไม้ร่วง", winter: "หิมะ" };

const KEY_DIR: Record<string, Dir> = {
  arrowup: "up",
  w: "up",
  arrowdown: "down",
  s: "down",
  arrowleft: "left",
  a: "left",
  arrowright: "right",
  d: "right",
};

/** True when the hero's feet box, moved a small step along `dir`, would be inside a blocked tile. */
function stepAheadBlocked(h: FreeHero, dir: Dir8, blocked: (x: number, y: number) => boolean): boolean {
  const v = DIR8_VEC[dir];
  const len = Math.hypot(v.x, v.y);
  return boxBlocked(h.x + (v.x / len) * 0.3, h.y + (v.y / len) * 0.3, blocked);
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How long A or Enter picks nothing after a text finished by itself. */
const TEXT_DONE_GUARD_MS = 500;

function isFormTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

/** How far (tiles) the hero rises into a doorway level with the street. */
const DOOR_RAISE = 0.9;
/** Every other door is drawn on a stone step, so the hero climbs further to fade out inside it. */
const STEP_DOOR_RAISE = 1.5;
const LEVEL_DOOR_BUILDINGS: ReadonlySet<string> = new Set([GALLERY_BUILDING_ID, "inn", "guild"]);

/** What a walk-in room (the gallery or a section building) needs from the town. */
export interface BuildingEntry {
  buildingId: string;
  art: TownArt;
  heroIndex: number;
  labelFont: string | null;
  /** The town's lights were on when the hero walked in. */
  night: boolean;
  /** Whether the hero is wearing the festival outfit. */
  outfit: boolean;
}

export interface TownSceneProps {
  /** A building's door: the page opens that section's window. */
  onOpenSection?: (section: TownSectionId) => void;
  /** A page window is open over the town: the town ignores keys. */
  paused?: boolean;
  /** False while the list view shows: no keys, no frames, no music. */
  active?: boolean;
  /** The HUD's "อ่านแบบรายการ" button. */
  onShowList?: () => void;
  /** The hero has walked through a door: the page shows that building's room. */
  onEnterBuilding?: (entry: BuildingEntry) => void;
  /** The building whose room is shown over the town, or null outside. */
  inside?: string | null;
}

export default function TownScene({
  onOpenSection,
  paused = false,
  active = true,
  onShowList,
  onEnterBuilding,
  inside = null,
}: TownSceneProps = {}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [heroIndex, setHeroIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [shownStore] = useState<ShownStore>(() => createShownStore(0));
  /** The text box whose typing has finished; a new box is still typing until it is this one. */
  const [typedDialog, setTypedDialog] = useState<DialogState | null>(null);
  const [choiceIndex, setChoiceIndex] = useState(0);
  const [env, setEnv] = useState<{ time: TimeOfDay; season: Season; forced: boolean }>({
    time: "day",
    season: "summer",
    forced: false,
  });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [art, setArt] = useState<TownArt | null>(artCache);
  const [artFailed, setArtFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  /** Guide panel: opens on first spawn; closed, it folds into a side tab. */
  const [guideOpen, setGuideOpen] = useState(false);
  /** Character menu, from the menu's "เปลี่ยนตัวละคร" (Owner, 2026-12-17). */
  const [heroMenuOpen, setHeroMenuOpen] = useState(false);
  /**
   * One menu button in place of the four side tabs (Owner, 2026-12-17: "รวม
   * ปุ่มทั้งหมดเข้าไปเป็นปุ่มเมนู"): music, effects, character and town map.
   */
  const [menuOpen, setMenuOpen] = useState(false);
  /** Sound is on by default, chosen on the loading screen and remembered (Owner, 2026-12-17). */
  const [soundOn, setSoundOn] = useState(true);
  /** Music has its own tab (Owner, 2026-12-17: "แยกปุ่มเพลง"); on by default, remembered. */
  const [musicOn, setMusicOn] = useState(true);
  /** Bug Hunt side quest phase (never saved: a refresh is a normal town). */
  const [questPhase, setQuestPhase] = useState<QuestPhase>("town");
  const [heartsLeft, setHeartsLeft] = useState(newHearts().left);
  // Owner 2026-12-18: the warrior's 3 shields show beside the hearts; state changes only when the count does.
  const [shieldsLeft, setShieldsLeft] = useState(SHIELD_MAX);
  const shieldsSentRef = useRef(SHIELD_MAX);
  const syncShieldsRef = useRef(() => {});
  syncShieldsRef.current = () => {
    const left = guardRef.current.left;
    if (left === shieldsSentRef.current) return;
    shieldsSentRef.current = left;
    setShieldsLeft(left);
  };
  /** The pause card is over the fight (Esc, or the tab was hidden). */
  const [questPaused, setQuestPaused] = useState(false);
  /** The slow pace shared with the mini-games, for the fight. */
  const [questSlow, setQuestSlow] = useState(false);
  /** Jai's drill before the first fight (Owner, 2026-12-25); no bug comes while it is on. */
  const [drillOn, setDrillOn] = useState(false);
  const [drillPoint, setDrillPoint] = useState<DrillTarget | null>(null);
  const drillOnRef = useRef(false);
  const drillRef = useRef(newDrill(false, 2));
  const drilledRef = useRef(false);
  /** How the last fight was lost, for the defeat card. */
  const [defeatInfo, setDefeatInfo] = useState<{ cause: HitCause; bossLeft: number | null }>({ cause: "bug", bossLeft: null });
  /** The won fight and every hero's best, for the badge window. */
  const [wonRun, setWonRun] = useState<BossRun>({ seconds: 0, hits: 0 });
  const stars = starsOf(wonRun);
  const [records, setRecords] = useState<BugHuntRecords>({});
  /** The quest's one-line status (Jai's beats, the boss warning): an aria-live line that takes no keys. */
  const [questNotice, setQuestNotice] = useState("");
  /** The Bug Hunter Badge window after a win (BH-4). */
  const [badgeOpen, setBadgeOpen] = useState(false);
  /** The stamps earned and the book's own memory (stampBook.ts). */
  const [stampBook, setStampBook] = useState<ReturnType<typeof readBook>>({ earned: [], book: NEW_BOOK, review: false });
  /** The book is open, with the stamps it presses now. */
  const [openBook, setOpenBook] = useState<readonly StampPlace[] | null>(null);
  const { quest: lanternQuest, questRef: lanternQuestRef, change: changeLanternQuest, reset: resetLanternQuest } = useLanternQuest();
  useEffect(() => {
    if (!heroOpen(heroRef.current, lanternQuestRef.current.lit)) {
      heroRef.current = 0;
      setHeroIndex(0);
    }
  }, [heroIndex, lanternQuest.lit, lanternQuestRef]);
  const [questBookOpen, setQuestBookOpen] = useState(false);
  const [fishing, setFishing] = useState<FishTrip | null>(null);
  const [fishBook, setFishBook] = useState<{ feed: CatCoat | null; back: FishTrip | null } | null>(null);
  const [fishBookData, setFishBookData] = useState<FishBookData>(NEW_FISH_BOOK);
  const [fishKeep, setFishKeep] = useState<FishKeep>(NEW_KEEP);
  const keepRef = useRef<FishKeep>(NEW_KEEP);
  const refreshFish = useCallback(() => {
    const nextKeep = readKeep();
    keepRef.current = nextKeep;
    setFishKeep(nextKeep);
    setFishBookData(readFishBook());
  }, []);
  const updateKeep = useCallback((next: FishKeep) => {
    saveKeep(next);
    keepRef.current = next;
    setFishKeep(next);
  }, []);
  useEffect(() => {
    refreshFish();
  }, [refreshFish]);
  const folkTurnRef = useRef<Partial<Record<FolkId, number>>>({});
  const runawaysRef = useRef<Runaways | null>(null);
  const thiefRef = useRef<ThiefState | null>(null);
  const rodRef = useRef(false);
  useEffect(() => {
    try {
      rodRef.current = parseRod(window.localStorage.getItem(ROD_KEY));
    } catch {
      rodRef.current = false;
    }
  }, []);
  const openTalkRef = useRef<(speaker: string, pages: readonly string[], ask: DialogAsk | null, folkIdx?: number, isJai?: boolean) => void>(() => undefined);
  const [toast, setToast] = useState("");
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast("");
    }, 3000);
  }, []);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);
  /** What a full book or the lantern night opens. */
  const [feast, setFeast] = useState<"festival" | "card" | "lantern" | "poster" | "reveal" | null>(null);
  const [lanternOpening, setLanternOpening] = useState(false);
  const [wantedNick, setWantedNick] = useState<string>(nicknameCopy.sneak);
  const feastRef = useRef(feast);
  feastRef.current = feast;
  const stampBookRef = useRef(stampBook);
  stampBookRef.current = stampBook;
  const badgeRef = useRef(false);
  badgeRef.current = badgeOpen;

  /**
   * The hero walks freely at any angle (Owner 2026-12-18: "ฮีโร่เดินในแนวเฉียงได้
   * … เคลื่อนที่แบบหมุนได้รอบเหมือนการเคลื่อนไหวของอนาล็อคจอย"). `freeRef` is the
   * truth; `playerRef` is its standing grid view for doors, saves and the NPCs.
   */
  const freeRef = useRef<FreeHero>(createFreeHero(TOWN_SPAWN, "up"));
  const playerRef = useRef<Walker>(heroWalker(freeRef.current));
  const setHero = useCallback((h: FreeHero) => {
    freeRef.current = h;
    playerRef.current = heroWalker(h);
  }, []);
  const jaiRef = useRef<WanderState>({ walker: createWalker(JAI_START, "left"), wait: 1, stepsLeft: 0, dir: null, paused: false });
  const catsRef = useRef<CatState[]>(
    TOWN_CATS.map((c, i) => ({
      wander: { walker: createWalker(c.start, i % 2 ? "left" : "right"), wait: 1 + i, stepsLeft: 0, dir: null, paused: false },
    })),
  );
  const folkRef = useRef<WanderState[]>(newFolk());
  const eventsRef = useRef<EventsState | null>(null);
  const autoRef = useRef<TownAutoWalk | null>(null);
  /** Every cat but the one at the hero's heels: that one is never in the way. */
  const strayCats = useCallback(() => (catFollows(stampBookRef.current) ? catsRef.current.filter((_, i) => i !== FOLLOWER) : catsRef.current), []);
  const dustRef = useRef<{ last: number; puffs: { x: number; y: number; born: number }[] }>({ last: 0, puffs: [] });
  /**
   * The hero's B attack (Owner, 2026-12-17), times in performance.now() ms:
   * the pose plays, a shot flies, Jai says "เอ๊อะ!" if it reaches him.
   */
  const attackRef = useRef<{
    cls: HeroClass;
    start: number;
    facing: Dir8;
    from: TilePoint;
    /** The hero's real position (tiles) and the unit aim at the press (Owner 2026-12-19: lock-on). */
    at: { x: number; y: number };
    aim: { x: number; y: number };
    tiles: number;
    hitsJai: boolean;
    landed: boolean;
    /** A charge move: the pose only, its effect is drawn from chargeRef. */
    noShot?: boolean;
    /** Cat hero only: which scratch beat (0-2) or treat-bag shake is playing. */
    act?: Beat | "shake";
  } | null>(null);
  const catBeatRef = useRef<{ beat: Beat; at: number } | null>(null);
  const nineUsedRef = useRef(false);
  const heroBlinkSecondsRef = useRef(HIT_INVULN);
  /** B pressed mid-step: attack as soon as the hero stands on a tile. */
  const attackQueuedRef = useRef(false);
  /** A full charge released mid-dash: fires on landing (review #57 (a)). */
  const pendingChargeRef = useRef<{ cls: HeroClass; at: number } | null>(null);
  const fireChargeRef = useRef<() => void>(() => undefined);
  const lastAttackRef = useRef<number | null>(null);
  const startAttackRef = useRef<() => void>(() => undefined);
  /** performance.now() until which "เอ๊อะ!" shows over Jai. */
  const ouchUntilRef = useRef(0);
  const guideOpenRef = useRef(false);
  const heroMenuOpenRef = useRef(false);
  const shownRef = useRef(0);
  const stepCountRef = useRef(0);
  const heroMenuRef = useRef<HTMLDivElement | null>(null);
  const guidePanelRef = useRef<HTMLDivElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const menuListRef = useRef<HTMLDivElement | null>(null);
  const menuOpenRef = useRef(false);
  /** A panel opened from the keyboard takes focus; one opened by a tap does not. */
  const focusPanelRef = useRef(false);
  const arriveRef = useRef<(buildingId: string) => void>(() => undefined);
  const heldRef = useRef<Dir[]>([]);
  /** The analog stick's offset (length 0..1), or null when no finger is on it. */
  const stickRef = useRef<{ x: number; y: number } | null>(null);
  const stickDirRef = useRef<Dir | null>(null);
  const onOpenSectionRef = useRef(onOpenSection);
  onOpenSectionRef.current = onOpenSection;
  const onShowListRef = useRef(onShowList);
  onShowListRef.current = onShowList;
  const onEnterBuildingRef = useRef(onEnterBuilding);
  onEnterBuildingRef.current = onEnterBuilding;
  const insideRef = useRef(inside);
  insideRef.current = inside;
  const externalPausedRef = useRef(paused);
  externalPausedRef.current = paused;
  const openBookRef = useRef(openBook);
  openBookRef.current = openBook;
  const questBookOpenRef = useRef(questBookOpen);
  questBookOpenRef.current = questBookOpen;
  const fishBookRef = useRef(fishBook);
  fishBookRef.current = fishBook;
  const fishingRef = useRef(fishing);
  fishingRef.current = fishing;
  const viewRef = useRef({ cam: { x: 0, y: 0 }, scale: 2, dpr: 1 });
  const pointerDownRef = useRef<{ point: TapPoint; wasOpen: boolean } | null>(null);
  /** When a press outside last closed the menu: the same tap must not also walk (the stick zone cannot tell). */
  const menuTapAtRef = useRef(-Infinity);
  const startTapTargetRef = useRef<(target: InteractionTarget, tries?: number) => void>(() => undefined);
  /**
   * A door's animation, walking in or back out; nothing else reacts
   * meanwhile. `start` is set by the first frame that sees it, so a stopped
   * loop never skips it. `skip`: no walk, only the iris. `handed`: the page was told.
   */
  const doorRef = useRef<{
    kind: "in" | "out";
    building: TownBuilding;
    start: number | null;
    skip?: boolean;
    handed?: boolean;
  } | null>(null);
  /** The building last walked into, so the way out uses its door. */
  const enteredRef = useRef<TownBuilding | null>(null);
  const wasIndoorsRef = useRef(false);
  /** Action prompt bar and its last drawn text (Owner, 2026-12-26: updated via ref, no setState per frame). */
  const promptBarRef = useRef<HTMLParagraphElement | null>(null);
  const promptTextRef = useRef<string | null>(null);
  const pausedRef = useRef(paused);
  /** A window of the page or of the town itself lies over the town. */
  const covered = paused || openBook !== null || questBookOpen || fishBook !== null || feast !== null || fishing !== null;
  const hudCovered = covered || badgeOpen;
  pausedRef.current = covered;
  /** Town canvas is hidden behind a full overlay (not fishing/feast, which show the town). */
  const canvasHidden = paused || openBook !== null || questBookOpen || fishBook !== null;
  const canvasHiddenRef = useRef(canvasHidden);
  canvasHiddenRef.current = canvasHidden;
  const activeRef = useRef(active);
  activeRef.current = active;
  /** Starts or stops the frame loop when `active` changes (set by the loop effect). */
  const loopSyncRef = useRef<() => void>(() => undefined);
  const dialogRef = useRef<DialogState | null>(null);
  const questRef = useRef<QuestPhase>("town");
  // Bug Hunt combat (BH-2). Times are on the quest clock (the loop's dt).
  const questClockRef = useRef(0);
  const lastDashRef = useRef<number | null>(null);
  // Owner 2026-12-18: dash and dodge each have their own input; both run as a short slide.
  const dashRef = useRef<{ dir: Dir8; left: number; kind: "dash" | "dodge" } | null>(null);
  const lastDodgeRef = useRef<number | null>(null);
  /** Scene second the last dodge roll began (the roll pose is drawn from it). */
  const rollAtRef = useRef(-Infinity);
  /** Quest second of the last "PERFECT!" dodge, and the scene second slow motion ends. */
  const lastPerfectRef = useRef<number | null>(null);
  const slowUntilRef = useRef(0);
  /** Warrior shields (Owner 2026-12-18); only the warrior takes hits on them. */
  const guardRef = useRef<Guard>(newGuard());
  /** Seconds the B button has been held in a fight, or null when it is not. */
  const bHeldRef = useRef<number | null>(null);
  const chargeRef = useRef<{ cls: HeroClass; facing: Dir8; from: TilePoint; move: ChargeMove; start: number; applied?: boolean } | null>(null);
  // Bug Hunt enemies (BH-3): the pure world, Jai's over-head tag, the status line's end time.
  const worldRef = useRef<QuestWorld | null>(null);
  const jaiTagRef = useRef<{ text: string; until: number }>({ text: "", until: 0 });
  const noticeUntilRef = useRef(0);
  /** Index of the last charge tick played (a tick every 0.25 s of the hold). */
  const chargeTickRef = useRef(0);
  const lastTinkRef = useRef(-Infinity);
  const heartsRef = useRef<Hearts>(newHearts());
  const questPausedRef = useRef(false);
  questPausedRef.current = questPaused;
  const questSlowRef = useRef(false);
  questSlowRef.current = questSlow;
  /** This boss fight so far: the quest second it began and the hits taken since. */
  const bossRunRef = useRef({ start: 0, hits: 0 });
  /** World px the camera may go past the map's bottom, so the touch pad covers no fighter; eased in and out. */
  const camExtraRef = useRef(0);
  const pierLiftRef = useRef(0);
  const hurtHeroRef = useRef<(source: HitSource) => void>(() => undefined);
  // Owner, 2026-12-18: "เมื่อหัวใจเหลือดวงสุดท้าย จ๋ายจะให้กาแฟ แล้วเลือดฮีโร่จะเพิ่มขึ้นหนึ่งหัวใจ"
  // (once per fight). Owner, 2026-12-19: "ตอนที่จ๋ายเอากาแฟให้ทำเป็นคัตซีนแทน ที่จะหยุดทุกอย่างมีแค่จ๋ายที่วิ่งเอากาแฟไปให้แล้วขึ้นเป็นบทสนทนาแทนที่ข้อความลอยแบบเดิม
  // จากนั้นหัวใจเพิ่มแล้วทุกอย่างก็กลับมาเคลื่อนไหวปกติ ... พิจารณาทำให้มันออกมาสมูทด้วย". A cutscene: the fight freezes, only Jai moves.
  // Jai runs over ("run"), stops ("arrive"), his text box is open ("talk"), the cup flies ("fly"), a beat ("after"). Scene seconds.
  const coffeeRef = useRef<{
    phase: "run" | "arrive" | "talk" | "fly" | "after";
    start: number;
    from?: { x: number; y: number };
    heroAt?: TilePoint;
  } | null>(null);
  /** Drives the letterbox bars while the coffee cutscene plays. */
  const [cutsceneOn, setCutsceneOn] = useState(false);
  const coffeeGivenRef = useRef(false);
  // Overhaul round 1 (Owner, 2026-12-18): effects (scene seconds), the hero's
  // squash & stretch and hit flash, Jai's walk to safety and his reactions.
  const fxRef = useRef<FxState>(newFx());
  const heroSquashRef = useRef<{ kind: SquashKind; at: number; axis: "x" | "y" }>({ kind: "land", at: -Infinity, axis: "x" });
  const heroHurtAtRef = useRef(-Infinity);
  // BH-R2-6: which way the hurt recoil pushes the hero (away from the enemy that hit).
  const heroRecoilSignRef = useRef<-1 | 0 | 1>(0);
  const jaiQuestRef = useRef<{ path: TilePoint[]; think: number; reaction: { kind: JaiReaction; at: number } | null; bossMode: BossMode | null }>({
    path: [],
    think: 0,
    reaction: null,
    bossMode: null,
  });
  // Keyboard focus for Jai's welcome on the hero select: the box's first
  // button while it is open, the picker's first control once it closes.
  const dialogBoxRef = useRef<HTMLDivElement | null>(null);
  const selectBoxRef = useRef<HTMLDivElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const returnToMenuToggleRef = useRef(false);
  const focusWelcomeRef = useRef(false);
  const playingRef = useRef(false);
  const heroRef = useRef(0);
  const envRef = useRef(env);
  const reducedRef = useRef(false);
  const lastLineRef = useRef<number | null>(null);
  const randRef = useRef(mulberry32(Date.now() % 100000));

  const artRef = useRef<TownArt | null>(null);
  const labelFontRef = useRef<string | null>(null);
  const loadingRef = useRef(true);
  const padRef = useRef<HTMLDivElement | null>(null);
  /** CSS px of the screen bottom that the touch pad covers (0 when hidden). */
  const padCoverRef = useRef(0);
  artRef.current = art;
  loadingRef.current = loading;
  dialogRef.current = dialog;
  questRef.current = questPhase;
  playingRef.current = playing;
  heroRef.current = heroIndex;
  envRef.current = env;
  reducedRef.current = reducedMotion;
  guideOpenRef.current = guideOpen;
  heroMenuOpenRef.current = heroMenuOpen;
  menuOpenRef.current = menuOpen;

  // ------------------------------------------------ remember this visitor
  // Owner, 2026-12-17: "ให้จดจำลูกค้าในเครื่องนี้ไว้ กดดูผลงานแล้วกดกลับไปเมือง
  // ไม่ต้องเข้าหน้าโหลดดิ้งหรือเลือกตัวละครใหม่ ให้กลับไปที่ตำแหน่งเดิมที่ user อยู่".
  // The hero, its tile and facing, and the greeting flag live in
  // localStorage on this device only (townSave.ts).
  /** The first-visit greeting (the town map on first spawn) was shown. */
  const greetedRef = useRef(false);
  /** Jai's welcome pages started on this hero select (townWelcome.ts). */
  const welcomeStartedRef = useRef(false);
  /** The visitor skipped Jai's welcome on the hero select. */
  const welcomeSkippedRef = useRef(false);
  /** Last text written, so the loop writes only when something changed. */
  const savedRef = useRef<string | null>(null);

  const saveTown = useCallback(() => {
    if (!playingRef.current) return;
    const p = playerRef.current;
    const value = townSaveValue({
      hero: HERO_CHOICES[heroRef.current].id,
      // Mid-step, the tile being entered (it was free to enter).
      tile: p.target ?? p.tile,
      facing: freeRef.current.facing,
      greeted: greetedRef.current,
    });
    if (value === savedRef.current) return;
    savedRef.current = value;
    try {
      window.localStorage.setItem(TOWN_SAVE_KEY, value);
    } catch {
      // Private mode or full storage: the town still works, it just forgets.
    }
  }, []);

  /** Through a door: the hero waits outside it for the way back, and the page takes over. */
  const enterBuilding = useCallback(
    (entryArt: TownArt, building: TownBuilding) => {
      enteredRef.current = building;
      setHero(createFreeHero(doorApproach(building), "down"));
      saveTown();
      onEnterBuildingRef.current?.({
        buildingId: building.id,
        art: entryArt,
        heroIndex: heroRef.current,
        labelFont: labelFontRef.current,
        night: tintFor(envRef.current.time).lightsOn,
        outfit: lanternQuestRef.current.outfit,
      });
    },
    [lanternQuestRef, saveTown, setHero],
  );

  // A returning visitor skips the loading screen, the hero select and the
  // greeting, and stands where they left. Runs before the first paint, so on
  // a page change back to the town nothing flashes; on a refresh the layout's
  // inline script has already hidden the first-visit screens.
  useLayoutEffect(() => {
    const save = readTownSave();
    if (!save) {
      document.getElementById(TOWN_RETURN_STYLE_ID)?.remove();
      return;
    }
    const i = heroIndexOf(save.hero);
    setHero(createFreeHero(save.tile, save.facing));
    greetedRef.current = save.greeted;
    heroRef.current = i;
    playingRef.current = true;
    loadingRef.current = false;
    setHeroIndex(i);
    setPlaying(true);
    setLoading(false);
  }, [setHero]);

  // Write on every tile and turn (in the loop), on a hero change, and when
  // the page goes away (refresh, another page, closing the tab).
  useEffect(() => {
    saveTown();
  }, [heroIndex, playing, saveTown]);
  useEffect(() => {
    window.addEventListener("pagehide", saveTown);
    return () => {
      window.removeEventListener("pagehide", saveTown);
      saveTown();
    };
  }, [saveTown]);

  // ------------------------------------------------------------- sprites
  useEffect(() => {
    if (artCache) {
      setArt(artCache);
      return;
    }
    if (!active) return;
    let alive = true;
    // Deferred one tick: /?view=list turns `active` off right after mount, and
    // the list view must not pay for loading the art.
    const timer = window.setTimeout(() => {
      loadTownArtOnce()
        .then((a) => alive && setArt(a))
        .catch(() => alive && setArtFailed(true));
    }, 0);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [active]);

  // ------------------------------------------------- Thai pixel label font
  // TA GBA monothai MAX, self-hosted through next/font in the root layout
  // (--font-thai-pixel). The variable holds a list: the font, then next/font's
  // fallback face built on local("Arial"). Phones without Arial (Android)
  // make document.fonts.load() reject for the whole list, which used to
  // leave every board and name tag blank (Owner's screenshot, 2026-12-17).
  // So only the first family is loaded, and the labels turn on whatever
  // happens (load, failure or a 2 s timeout); the canvas redraws each frame,
  // so the pixel font shows as soon as it is ready.
  useEffect(() => {
    let alive = true;
    const family = labelFamily(getComputedStyle(document.documentElement).getPropertyValue("--font-thai-pixel"));
    if (!family) return;
    const turnOn = () => {
      if (alive) labelFontRef.current = family;
    };
    const timer = window.setTimeout(turnOn, 2000);
    const first = family.split(",")[0].trim();
    if (document.fonts?.load) {
      document.fonts.load(`16px ${first}`, "จ๋าย Web Dev โรงเตี๊ยม").then(turnOn, turnOn);
    } else {
      turnOn();
    }
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, []);

  // ---------------------------------------------- stop long-press menus
  // A long press on the pad or the canvas must never open the browser's
  // context menu, text selection or iOS callout (Owner, 2026-12-17). The
  // native, non-passive touchstart also stops double-tap zoom and the
  // synthetic mouse events; the A/B and D-pad act on pointerdown.
  useEffect(() => {
    const pad = padRef.current;
    const canvas = canvasRef.current;
    const stop = (e: Event) => e.preventDefault();
    const targets = [pad, canvas].filter((t): t is HTMLDivElement | HTMLCanvasElement => t !== null);
    for (const t of targets) {
      t.addEventListener("touchstart", stop, { passive: false });
      t.addEventListener("contextmenu", stop);
    }
    return () => {
      for (const t of targets) {
        t.removeEventListener("touchstart", stop);
        t.removeEventListener("contextmenu", stop);
      }
    };
  }, [playing]);

  // ---------------------------------------------- touch pad cover
  // How much of the screen bottom the touch pad covers, so the camera can
  // keep the player (and Jai's name tag) clear of the A/B and D-pad.
  useEffect(() => {
    const pad = padRef.current;
    if (!pad) {
      padCoverRef.current = 0;
      return;
    }
    const measure = () => {
      const rect = pad.getBoundingClientRect();
      padCoverRef.current = rect.height > 0 ? Math.max(0, window.innerHeight - rect.top) : 0;
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(pad);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [playing]);

  // ---------------------------------------------------- time, season, motion
  useEffect(() => {
    const debug = parseTownDebug(window.location.search);
    const update = () => {
      setEnv({
        ...townWeather(debug, stampBook.book, stampBook.earned.length, new Date()),
        forced: Boolean(debug.time || debug.season),
      });
    };
    update();
    const id = window.setInterval(update, 60_000);
    return () => window.clearInterval(id);
  }, [stampBook]);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setReducedMotion(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);
    return () => mq.removeEventListener("change", onMq);
  }, []);

  // ------------------------------------------------------------ dialog text
  // The text types out one letter (with its Thai marks) at a time, about 30
  // a second, and each letter "speaks" a short blip: Jai's own voice, a soft
  // beep for everything else (Owner, 2026-12-17, like Undertale). A shows the
  // whole text at once. Reduced motion shows it at once with one blip.
  const setShownLength = useCallback(
    (n: number, box: DialogState) => {
      shownRef.current = n;
      shownStore.set(n);
      setTypedDialog(n >= box.text.length ? box : null);
    },
    [shownStore],
  );
  /** When the text finished by itself; 0 while it types or when a press finished it. */
  const textDoneAtRef = useRef(0);
  useEffect(() => {
    if (!dialog) return;
    textDoneAtRef.current = 0;
    const voice = dialog.isJai ? "jai" : "neutral";
    townAudio.play("open");
    if (reducedMotion) {
      setShownLength(dialog.text.length, dialog);
      textDoneAtRef.current = performance.now();
      const first = [...dialog.text].find(isBlipUnit);
      if (first) townAudio.blip(voice, first);
      return;
    }
    const stops = typeStops(dialog.text);
    setShownLength(0, dialog);
    let i = 0;
    let timer = 0;
    const next = () => {
      if (i >= stops.length || shownRef.current >= dialog.text.length) return;
      const from = i === 0 ? 0 : stops[i - 1];
      const unit = dialog.text.slice(from, stops[i]);
      setShownLength(stops[i], dialog);
      if (isBlipUnit(unit)) townAudio.blip(voice, unit);
      i += 1;
      if (i >= stops.length) textDoneAtRef.current = performance.now();
      timer = window.setTimeout(next, unitDelay(unit));
    };
    timer = window.setTimeout(next, 120);
    return () => window.clearTimeout(timer);
  }, [dialog, reducedMotion, setShownLength]);

  // Sound: read the saved choice; browsers start audio only after a tap or key.
  useEffect(() => {
    let on = true;
    let music = true;
    try {
      on = soundOnFromStorage(window.localStorage.getItem(SOUND_STORAGE_KEY));
      music = soundOnFromStorage(window.localStorage.getItem(MUSIC_STORAGE_KEY));
    } catch {
      on = true;
      music = true;
    }
    setSoundOn(on);
    setMusicOn(music);
    townAudio.setEnabled(on);
    townAudio.setMusicEnabled(music);
    const unlock = () => townAudio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      townAudio.setEnabled(false);
      townAudio.setMusicEnabled(false);
    };
  }, []);

  /** Effects and talking blips on or off from a tap or key (which also lets audio start). */
  const chooseEffects = useCallback((on: boolean) => {
    setSoundOn(on);
    townAudio.setEnabled(on);
    if (on) townAudio.play("toggle");
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, soundStorageValue(on));
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  }, []);

  /** Background music on or off, apart from the effects. */
  const chooseMusic = useCallback((on: boolean) => {
    setMusicOn(on);
    townAudio.setMusicEnabled(on);
    townAudio.play("menu");
    try {
      window.localStorage.setItem(MUSIC_STORAGE_KEY, soundStorageValue(on));
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  }, []);

  /** The loading screen's เปิดเสียง / ปิดเสียง sets effects and music together. */
  const chooseSound = useCallback(
    (on: boolean) => {
      chooseMusic(on);
      chooseEffects(on);
    },
    [chooseEffects, chooseMusic],
  );

  // A visitor's own song from the inn in place of the town's music (Owner, 2026-12-25).
  const [townTheme, saveTownTheme] = useTownTheme();
  const toggleTheme = useCallback(() => {
    if (townTheme) saveTownTheme({ ...townTheme, on: !townTheme.on });
    townAudio.play("menu");
  }, [townTheme, saveTownTheme]);

  const toggleSound = useCallback(() => chooseEffects(!townAudio.isEnabled()), [chooseEffects]);
  const toggleMusic = useCallback(() => chooseMusic(!townAudio.isMusicEnabled()), [chooseMusic]);

  // Background music follows the map: season and time of day (Owner,
  // 2026-12-17: Christmas 8-bit at year end). Its own tab turns it on and
  // off; it stops while the tab is hidden. While the Bug Hunt fight is on, the
  // battle theme plays instead (Owner, 2026-12-19: "อยากได้เพลงประกอบตอน
  // อีเว้นสู้บั๊ก เป็นเพลง8บิทพิกเซล มันส์ๆ เหมาะกับช่วงต่อสู้"). After the
  // boss falls, the victory tune plays until the badge window closes (Owner,
  // 2026-12-24: "เพิ่มเพลงฉลองตอนชนะบอสบั๊กฮันท์").
  const fighting = questFighting(questPhase);
  const celebrating = questPhase === "victory";
  useEffect(() => {
    if (active && fighting) {
      townAudio.setMusic("bug-battle");
      return;
    }
    if (active && celebrating) {
      townAudio.setMusic("bug-victory");
      return;
    }
    // Inside a building the town is inactive. The gallery has its own tune
    // (Owner, 2026-12-24: "ทำตีมเพลงที่เล่นเฉพาะในแกลเลอรี่"), and so does
    // every other room (Owner, 2026-12-24).
    if (inside === GALLERY_BUILDING_ID) {
      townAudio.setMusic("gallery");
      return;
    }
    if (inside !== null && isInteriorId(inside)) {
      townAudio.setMusic(`room-${inside}`);
      return;
    }
    townAudio.setMusic(active || inside ? musicFor(env.season, env.time, new Date().getMonth()) : null);
  }, [active, inside, fighting, celebrating, env.season, env.time]);

  // Back from a building: the hero walks out of its door. Leaving a room for
  // the list view is not a return (the town stays inactive then).
  useEffect(() => {
    if (inside !== null) {
      wasIndoorsRef.current = true;
      return;
    }
    if (!wasIndoorsRef.current || !active) return;
    wasIndoorsRef.current = false;
    const building = enteredRef.current;
    doorRef.current = reducedRef.current || !building ? null : { kind: "out", building, start: null };
    canvasRef.current?.focus({ preventScroll: true });
  }, [active, inside]);

  // A page window or the list view: drop held keys, stick, held B and the auto-walk.
  useEffect(() => {
    if (covered || !active) {
      heldRef.current = [];
      stickRef.current = null;
      stickDirRef.current = null;
      bHeldRef.current = null;
      autoRef.current = null;
    }
    loopSyncRef.current();
  }, [active, covered, feast]);
  useEffect(() => () => townAudio.setMusic(null), []);

  /**
   * Closes the text box (B, Esc, ✕ or "ปิด"). On the hero select it skips
   * Jai's welcome; after the in-town welcome line the town map opens, as
   * the first visit did before the welcome box.
   */
  /** After Jai's welcome closes on the hero select: the picker's first control. */
  const focusPicker = useCallback(() => {
    window.setTimeout(() => selectBoxRef.current?.querySelector<HTMLButtonElement>("button")?.focus(), 0);
  }, []);

  const closeDialog = useCallback(() => {
    const d = dialogRef.current;
    if (d) townAudio.play("close");
    setDialog(null);
    if (d?.coffee) {
      // Jai's coffee line is read: the cup flies from where he stands (the town-only parts below do not apply).
      const cf = coffeeRef.current;
      if (cf) coffeeRef.current = { phase: "fly", start: performance.now() / 1000, from: walkerPosition(jaiRef.current.walker) };
      canvasRef.current?.focus();
      return;
    }
    if (d?.quest) setQuestPhase((p) => questNext(p, "decline"));
    if (d?.welcome === "picker") {
      welcomeSkippedRef.current = true;
      focusPicker();
      return;
    }
    jaiRef.current = { ...jaiRef.current, paused: false, wait: 1.5 };
    if (d?.welcome === "town") {
      focusPanelRef.current = false;
      setGuideOpen(true);
    }
    canvasRef.current?.focus();
  }, [focusPicker]);

  // ------------------------------------------------------- Jai's welcome
  // Owner, 2026-12-17: "ข้อความจ๋ายให้ขึ้นล่างจอตั้งแต่ตอนเลือกตัวละครเลย
  // อธิบายคอนเซ็ปพอร์ตอันนี้ อธิบายว่าต้องเลือกตัวละคร ปุ่มอะไรใช้ยังไง แล้วที่
  // เหลือก็ตามเนื้อหาที่เราคุยกันไว้". Pages at the bottom of the hero select,
  // then one line in town with "ดูผลงาน" / "อ่านแบบรายการ"; once per device.
  const openPickerPage = useCallback((page: number) => {
    focusWelcomeRef.current = true;
    setChoiceIndex(0);
    setDialog({
      speaker: jaiWelcome.speaker,
      text: jaiWelcome.picker[page],
      isJai: true,
      choices: pickerChoices(page, jaiWelcome.picker.length, jaiWelcome),
      welcome: "picker",
      page,
    });
  }, []);

  const openTownLine = useCallback(() => {
    setChoiceIndex(0);
    setDialog({
      speaker: jaiWelcome.speaker,
      text: jaiWelcome.town,
      isJai: true,
      choices: townChoices(jaiWelcome),
      welcome: "town",
    });
  }, []);

  // A first visit: once the loading screen is gone, Jai starts talking on
  // the hero select. A returning visitor (save restored) is already playing.
  useEffect(() => {
    if (loading || playing || welcomeStartedRef.current) return;
    if (!shouldStartWelcome(greetedRef.current)) return;
    welcomeStartedRef.current = true;
    openPickerPage(0);
  }, [loading, openPickerPage, playing]);

  // Each welcome page on the hero select: keyboard focus on its first
  // button ("ถัดไป" or "เข้าใจแล้ว"), or ✕, so it never drops to the page.
  useEffect(() => {
    if (dialog?.welcome !== "picker" || !focusWelcomeRef.current) return;
    focusWelcomeRef.current = false;
    const box = dialogBoxRef.current;
    const target = box?.querySelector<HTMLButtonElement>(`.${styles.choice}`) ?? box?.querySelector<HTMLButtonElement>("button");
    target?.focus({ preventScroll: true });
  }, [dialog]);

  // Jai only chats now; navigation and the contact link live in the guide
  // (Owner, 2026-12-17).
  const openJaiLine = useCallback(() => {
    const i = pickJaiLine(lastLineRef.current, randRef.current);
    lastLineRef.current = i;
    setChoiceIndex(0);
    setDialog({
      speaker: "จ๋าย",
      text: JAI_RANDOM_LINES[i],
      isJai: true,
      choices: [
        { id: "more", label: "คุยต่อ" },
        { id: "close", label: "ปิด" },
      ],
    });
  }, []);

  // ------------------------------------------------------------ Bug Hunt
  // Owner, 2026-12-18: a side quest from the notice board in front of the
  // coffee shop (BUG_HUNT_QUEST.md). BH-1: offer, locked arena, quest bar, exit.
  const resetCombat = useCallback(() => {
    lastDashRef.current = null;
    lastDodgeRef.current = null;
    rollAtRef.current = -Infinity;
    lastPerfectRef.current = null;
    slowUntilRef.current = 0;
    guardRef.current = newGuard();
    syncShieldsRef.current();
    dashRef.current = null;
    bHeldRef.current = null;
    chargeRef.current = null;
    // Review #57 (a)/(c), BH-R2-1 (2026-12-18): a reset also clears the attack refs.
    attackRef.current = null;
    attackQueuedRef.current = false;
    pendingChargeRef.current = null;
    catBeatRef.current = null;
    questClockRef.current = 0;
    coffeeRef.current = null;
    setCutsceneOn(false);
    if (dialogRef.current?.coffee) setDialog(null);
    coffeeGivenRef.current = false;
    nineUsedRef.current = false;
    heroBlinkSecondsRef.current = HIT_INVULN;
    heartsRef.current = newHearts();
    setHeartsLeft(heartsRef.current.left);
    worldRef.current = null;
    chargeTickRef.current = 0;
    lastTinkRef.current = -Infinity;
    setBadgeOpen(false);
    jaiTagRef.current = { text: "", until: 0 };
    noticeUntilRef.current = 0;
    setQuestNotice("");
    setQuestPaused(false);
    bossRunRef.current = { start: 0, hits: 0 };
    fxRef.current = newFx();
    heroSquashRef.current = { kind: "land", at: -Infinity, axis: "x" };
    heroHurtAtRef.current = -Infinity;
    jaiQuestRef.current = { path: [], think: 0, reaction: null, bossMode: null };
  }, []);

  /** Finished or skipped on this device; without storage, in this visit. */
  const isDrilled = useCallback(() => {
    try {
      drilledRef.current ||= window.localStorage.getItem(DRILL_KEY) === "1";
    } catch {
      // Storage is off: this visit only.
    }
    return drilledRef.current;
  }, []);

  const endDrill = useCallback(() => {
    drillOnRef.current = false;
    drilledRef.current = true;
    setDrillOn(false);
    try {
      window.localStorage.setItem(DRILL_KEY, "1");
    } catch {
      // Storage is off: this visit only.
    }
    canvasRef.current?.focus({ preventScroll: true });
  }, []);

  const startQuest = useCallback((teach: boolean) => {
    autoRef.current = null;
    heldRef.current = [];
    attackRef.current = null;
    attackQueuedRef.current = false;
    setMenuOpen(false);
    setGuideOpen(false);
    setHeroMenuOpen(false);
    openerRef.current = null;
    returnToMenuToggleRef.current = false;
    resetCombat();
    try {
      setQuestSlow(parseSlow(window.localStorage.getItem(SLOW_KEY)));
    } catch {
      // Storage is off: the usual pace.
    }
    const cls = HERO_CHOICES[heroRef.current].attack;
    drillRef.current = newDrill(playsByTouch(), CLASS_STATS[cls].chargeSeconds, cls === "warrior");
    drillOnRef.current = teach || !isDrilled();
    setDrillOn(drillOnRef.current);
    // The whole town is the arena (Owner, 2026-12-18): the hero fights where
    // they stand; Jai walks to a safe spot on his own (no warp).
    jaiRef.current = { ...jaiRef.current, paused: true, dir: null, stepsLeft: 0 };
    townAudio.play("menu");
    setQuestPhase((p) => questNext(p, "accept"));
    window.setTimeout(() => canvasRef.current?.focus({ preventScroll: true }), 0);
  }, [isDrilled, resetCombat]);

  const endQuest = useCallback(() => {
    if (questRef.current === "town") return;
    heldRef.current = [];
    jaiRef.current = { ...jaiRef.current, paused: false, wait: 1.5 };
    townAudio.play("close");
    resetCombat();
    setQuestPhase("town");
    window.setTimeout(() => canvasRef.current?.focus({ preventScroll: true }), 0);
  }, [resetCombat]);

  // A won quest opens the Bug Hunter Badge window once the burst and fanfare have played.
  useEffect(() => {
    if (questPhase !== "victory") return;
    const id = window.setTimeout(() => setBadgeOpen(true), BADGE_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [questPhase]);

  const closeBadge = useCallback(() => {
    setBadgeOpen(false);
    endQuest();
  }, [endQuest]);

  /** The badge's call to action: the existing contact window (post office), never a new form or link. */
  const badgeToContact = useCallback(() => {
    setBadgeOpen(false);
    endQuest();
    onOpenSectionRef.current?.("contact");
  }, [endQuest]);

  /**
   * "ลองใหม่" after a loss starts the whole hunt over, small bugs first (Owner,
   * 2026-12-25); "ท้าบอสอีกรอบ" after a win goes on from the boss's entrance.
   */
  const retryQuest = useCallback(() => {
    const again = questRef.current === "victory";
    resetCombat();
    heldRef.current = [];
    townAudio.play("menu");
    if (again) {
      const h = playerRef.current;
      const hp = BOSS_HP_FOR[HERO_CHOICES[heroRef.current].attack];
      worldRef.current = startBossAgain(questClockRef.current, h.target ?? h.tile, randRef.current, occupiedTiles(jaiRef.current.walker), hp);
      setQuestNotice(BANNER_WARNING);
      noticeUntilRef.current = INTRO_AGAIN_SECONDS;
    }
    setQuestPhase((p) => questNext(p, again ? "retryBoss" : "retry"));
    window.setTimeout(() => canvasRef.current?.focus({ preventScroll: true }), 0);
  }, [resetCombat]);

  const resumeQuest = useCallback(() => {
    setQuestPaused(false);
    townAudio.play("menu");
    window.setTimeout(() => {
      // The drill's button comes back with its own focus; leave it there.
      if (document.activeElement?.closest("[data-drill]")) return;
      canvasRef.current?.focus({ preventScroll: true });
    }, 0);
  }, []);

  /** Esc or a hidden tab in a fight: everything holds still behind a card; nothing stays pressed. */
  const pauseQuest = useCallback(() => {
    if (!questFighting(questRef.current) || coffeeRef.current || dialogRef.current) return;
    heldRef.current = [];
    stickRef.current = null;
    stickDirRef.current = null;
    bHeldRef.current = null;
    setQuestPaused(true);
  }, []);

  const toggleQuestSlow = useCallback(() => {
    const next = !questSlowRef.current;
    setQuestSlow(next);
    try {
      window.localStorage.setItem(SLOW_KEY, next ? "1" : "0");
    } catch {
      // Storage is off: this fight only.
    }
  }, []);

  // BH-3 attaches enemy hits here; the dash's safety frames block them.
  useEffect(() => {
    /** BH-R2-6: recoil away from the nearest enemy. */
    const setRecoil = () => {
      const hp = { x: freeRef.current.x, y: freeRef.current.y };
      const wh = worldRef.current;
      const near = wh ? [...wh.bugs, ...(wh.boss ? [wh.boss] : [])] : [];
      let nearest: { x: number; y: number } | null = null;
      for (const e of near) if (!nearest || Math.hypot(e.x - hp.x, e.y - hp.y) < Math.hypot(nearest.x - hp.x, nearest.y - hp.y)) nearest = e;
      heroRecoilSignRef.current = nearest ? recoilSign(hp.x, nearest.x, freeRef.current.facing) : 0;
    };
    hurtHeroRef.current = (source) => {
      const now = questClockRef.current;
      if (now < heartsRef.current.safeUntil || heartsRef.current.left <= 0) return;
      const boss = worldRef.current?.boss ?? null;
      bossRunRef.current.hits += 1;
      const isWarrior = HERO_CHOICES[heroRef.current].attack === "warrior";
      // Owner 2026-12-18: the warrior's shields take hits before the hearts (bug 1, boss 3).
      if (isWarrior && guardRef.current.left > 0) {
        guardRef.current = absorbHit(guardRef.current, source, now).guard;
        syncShieldsRef.current();
        heartsRef.current = grantSafety(heartsRef.current, now + HIT_INVULN);
        townAudio.play("tink");
        const t = performance.now() / 1000;
        heroHurtAtRef.current = t;
        addShake(fxRef.current, t, SHAKE.hurt.mag, SHAKE.hurt.seconds, reducedRef.current);
        setRecoil();
        return;
      }
      // With no shield left a hit still restarts the warrior's 8 s regen wait.
      if (isWarrior) {
        guardRef.current = absorbHit(guardRef.current, source, now).guard;
        syncShieldsRef.current();
      }
      const before = heartsRef.current.left;
      heartsRef.current = takeHit(heartsRef.current, now);
      const revived =
        HERO_CHOICES[heroRef.current].attack === "cat" && heartsRef.current.left < before
          ? nineLives(heartsRef.current, now, nineUsedRef.current)
          : null;
      if (revived) {
        nineUsedRef.current = true;
        heartsRef.current = revived;
        heroBlinkSecondsRef.current = NINE_SAFE;
        const t = performance.now() / 1000;
        const reduced = reducedRef.current;
        heroHurtAtRef.current = t;
        heroSquashRef.current = { kind: "hurt", at: t, axis: "x" };
        addShake(fxRef.current, t, SHAKE.hurt.mag, SHAKE.hurt.seconds, reduced);
        hitStop(fxRef.current, t, HITSTOP.nine, reduced);
        const hp = { x: freeRef.current.x, y: freeRef.current.y };
        setRecoil();
        hitSparks(fxRef.current, hp.x * TOWN_TILE + TOWN_TILE / 2, hp.y * TOWN_TILE + 6, t, randRef.current, false, reduced);
        nineLivesRings(fxRef.current, hp.x * TOWN_TILE + TOWN_TILE / 2, hp.y * TOWN_TILE + TOWN_TILE / 2, t, NINE_PUSH_RADIUS * TOWN_TILE, reduced);
        if (worldRef.current) {
          pushBugs(worldRef.current, hp, NINE_PUSH_RADIUS, NINE_PUSH_TILES);
          addPopup(worldRef.current, { text: NINE_TEXT, x: hp.x, y: hp.y, born: now, seconds: 1.2, gold: true });
        }
        townAudio.play("skid");
        setHeartsLeft(heartsRef.current.left);
        return;
      }
      if (heartsRef.current.left < before) {
        heroBlinkSecondsRef.current = HIT_INVULN;
        townAudio.play("ouch");
        // The hit lands on the hero: white flash, squash, a short shake; Jai flinches.
        const t = performance.now() / 1000;
        const reduced = reducedRef.current;
        heroHurtAtRef.current = t;
        heroSquashRef.current = { kind: "hurt", at: t, axis: "x" };
        addShake(fxRef.current, t, SHAKE.hurt.mag, SHAKE.hurt.seconds, reduced);
        hitStop(fxRef.current, t, HITSTOP.hit, reduced);
        const hp = { x: freeRef.current.x, y: freeRef.current.y };
        setRecoil();
        hitSparks(fxRef.current, hp.x * TOWN_TILE + TOWN_TILE / 2, hp.y * TOWN_TILE + 6, t, randRef.current, false, reduced);
        jaiQuestRef.current.reaction = { kind: "flinch", at: t };
        jaiTagRef.current = { text: JAI_BEATS.wave1Tag, until: performance.now() + 700 };
        if (coffeeDue(before, heartsRef.current.left, coffeeGivenRef.current)) {
          coffeeGivenRef.current = true;
          coffeeRef.current = { phase: "run", start: t };
          setCutsceneOn(true);
          // Nothing fires or walks on by itself after the cutscene.
          setHero({ ...freeRef.current, vx: 0, vy: 0, walkClock: 0 });
          dashRef.current = null;
          chargeRef.current = null;
          bHeldRef.current = null;
          pendingChargeRef.current = null;
          attackQueuedRef.current = false;
          heldRef.current = [];
          stickRef.current = null;
          jaiTagRef.current = { text: "", until: 0 };
        }
      }
      setHeartsLeft(heartsRef.current.left);
      if (isDefeated(heartsRef.current)) {
        bHeldRef.current = null;
        dashRef.current = null;
        setDefeatInfo({
          cause: hitCause(source, boss?.mode ?? null),
          bossLeft: boss ? bossLeftPercent(boss.hp, boss.maxHp) : null,
        });
        setQuestPhase((p) => questNext(p, "lose"));
      }
    };
  }, [setHero]);

  /** What the player asks the hero to do now: the stick (any angle and strength) or the held keys. */
  const heroInput = useCallback(() => {
    const s = stickRef.current;
    return s && (s.x !== 0 || s.y !== 0) ? s : inputFromKeys(heldRef.current);
  }, []);

  // Owner 2026-12-18: dash has its own button (no double-tap); it follows the stick or keys at any angle.
  const dash = useCallback(() => {
    if (!questFighting(questRef.current) || dialogRef.current || coffeeRef.current || doorRef.current) return;
    if (questPausedRef.current) return;
    const now = questClockRef.current;
    if (!canDash(now, lastDashRef.current) || dashRef.current) return;
    const input = heroInput();
    const dir = dir8FromVector(input.x, input.y) ?? freeRef.current.facing;
    if (stepAheadBlocked(freeRef.current, dir, makeBlocked(occupiedTiles(jaiRef.current.walker)))) return;
    drillRef.current = { ...drillRef.current, dashes: drillRef.current.dashes + 1 };
    lastDashRef.current = now;
    dashRef.current = { dir, left: DASH_TILES, kind: "dash" };
    heartsRef.current = grantSafety(heartsRef.current, now + DASH_IFRAMES);
    heroSquashRef.current = { kind: "dash", at: performance.now() / 1000, axis: dir === "left" || dir === "right" ? "x" : "y" };
    townAudio.play("dash");
  }, [heroInput]);

  // Owner 2026-12-18: a short roll with safety frames; right before a hit it is a "PERFECT!" dodge (slow motion).
  const dodge = useCallback(() => {
    if (!questFighting(questRef.current) || dialogRef.current || coffeeRef.current || doorRef.current) return;
    if (questPausedRef.current) return;
    const now = questClockRef.current;
    if (!canDodge(now, lastDodgeRef.current) || dashRef.current) return;
    const input = heroInput();
    const dir = dir8FromVector(input.x, input.y) ?? freeRef.current.facing;
    // Blocked ahead: the hero rolls on the spot and still gets the i-frames.
    const rollTiles = stepAheadBlocked(freeRef.current, dir, makeBlocked(occupiedTiles(jaiRef.current.walker))) ? 0 : DODGE_TILES;
    lastDodgeRef.current = now;
    heartsRef.current = grantSafety(heartsRef.current, now + DODGE_IFRAMES);
    dashRef.current = { dir, left: rollTiles, kind: "dodge" };
    drillRef.current = { ...drillRef.current, dodges: drillRef.current.dodges + 1 };
    rollAtRef.current = performance.now() / 1000;
    townAudio.play("dash");
    const world = worldRef.current;
    if (!world) return;
    const threats: Threat[] = world.bugs.map((b) => ({ x: b.x, y: b.y, boss: false, charging: false, harmful: !spawning(b, now) }));
    if (world.boss) {
      threats.push({ x: world.boss.x, y: world.boss.y, boss: true, charging: world.boss.mode === "charge", harmful: bossHarmful(world.boss.mode) });
    }
    const at = { x: freeRef.current.x, y: freeRef.current.y };
    if (isPerfectDodge(at, threats, now, lastPerfectRef.current)) {
      lastPerfectRef.current = now;
      slowUntilRef.current = performance.now() / 1000 + SLOWMO_SECONDS;
      addPopup(world, { text: "PERFECT!", x: at.x, y: at.y, born: now });
      townAudio.play("chargeDing");
    }
  }, [heroInput]);

  const talkChoices = useCallback((hasMore: boolean, ask: DialogAsk | null, folkIdx?: number): DialogChoice[] => {
    if (hasMore) return [{ id: "talk-next", label: "ถัดไป" }];
    if (ask === "accept" && folkIdx !== undefined) {
      const pair = acceptChoices[FOLK[folkIdx].id];
      if (pair) {
        return [
          { id: "talk-yes", label: pair.yes },
          { id: "talk-no", label: pair.no },
        ];
      }
    }
    if (ask === "light") {
      return [
        { id: "talk-yes", label: questCopy.end.e1Choice.yes },
        { id: "talk-no", label: questCopy.end.e1Choice.no },
      ];
    }
    if (ask === "fish" || ask === "pond") {
      return [
        { id: "talk-yes", label: questCopy.ui.x9Choice.yes },
        { id: "talk-no", label: questCopy.ui.x9Choice.no },
      ];
    }
    if (ask === "rod") {
      return [{ id: "talk-yes", label: questCopy.rod.take }];
    }
    if (ask === "cast") {
      return [{ id: "talk-yes", label: questCopy.rod.go }];
    }
    return [{ id: "close", label: "ปิด" }];
  }, []);

  const openTalk = useCallback(
    (speaker: string, pages: readonly string[], ask: DialogAsk | null, folkIdx?: number, isJai = false) => {
      if (pages.length === 0) return;
      const rest = pages.slice(1);
      setChoiceIndex(0);
      setDialog({
        speaker,
        text: pages[0],
        isJai,
        choices: talkChoices(rest.length > 0, ask, folkIdx),
        folk: folkIdx,
        ...(rest.length > 0 ? { rest } : {}),
        ...(ask ? { ask } : {}),
      });
    },
    [talkChoices],
  );
  openTalkRef.current = openTalk;

  const startFishing = useCallback(
    (afterFestival = lanternQuestRef.current.lit) => {
      const trip: FishTrip = { season: envRef.current.season, time: envRef.current.time, afterFestival };
      setFishing(trip);
    },
    [lanternQuestRef],
  );

  const goFishing = useCallback(() => {
    if (rodRef.current) {
      closeDialog();
      startFishing(lanternQuestRef.current.lit);
      return;
    }
    const bueng = FOLK.find((f) => f.id === "bueng");
    openTalk(bueng?.name ?? "ลุงแห้ว", questCopy.rod.lines, "rod");
  }, [closeDialog, lanternQuestRef, openTalk, startFishing]);

  const fishAtPond = useCallback(() => {
    if (questStatus(lanternQuestRef.current, "fish") === "new") {
      const res = answerYes(lanternQuestRef.current, "bueng");
      changeLanternQuest(res.next);
    }
    goFishing();
  }, [changeLanternQuest, goFishing, lanternQuestRef]);

  const captureOpener = useCallback(() => {
    const active = captureFocus();
    if (active && menuListRef.current?.contains(active)) {
      returnToMenuToggleRef.current = true;
      openerRef.current = null;
    } else if (active && active !== canvasRef.current) {
      returnToMenuToggleRef.current = false;
      openerRef.current = active;
    } else {
      returnToMenuToggleRef.current = false;
      openerRef.current = null;
    }
  }, []);

  const openInteraction = useCallback(
    (target: InteractionTarget) => {
      setGuideOpen(false);
      openerRef.current = null;
      returnToMenuToggleRef.current = false;
      setChoiceIndex(0);
      const close: DialogChoice[] = [{ id: "close", label: "ปิด" }];
      if (target.kind === "jai") {
        const p = playerRef.current;
        jaiRef.current = { ...jaiRef.current, paused: true, walker: faceToward(jaiRef.current.walker, p.tile) };
        // Talking reaches further (Owner, 2026-12-26), so the hero turns to him.
        setHero({ ...freeRef.current, facing: faceToward(p, jaiRef.current.walker.tile).facing });
        openJaiLine();
        return;
      }
      if (target.kind === "fountain") {
        setDialog({ speaker: "น้ำพุ", text: DECOR_LINES.fountain, isJai: false, choices: close });
        return;
      }
      if (target.kind === "pond") {
        autoRef.current = null;
        heldRef.current = [];
        if (target.now) {
          fishAtPond();
          return;
        }
        setDialog({
          speaker: questCopy.rod.spot,
          text: questCopy.rod.ask,
          isJai: false,
          choices: [
            { id: "talk-yes", label: questCopy.ui.x9Choice.yes },
            { id: "talk-no", label: questCopy.ui.x9Choice.no },
          ],
          ask: "pond",
        });
        return;
      }
      if (target.kind === "tank") {
        refreshFish();
        townAudio.play("open");
        setFishBook({ feed: null, back: null });
        return;
      }
      if (target.kind === "cat") {
        townAudio.play("meow");
        const hasFish = keepRef.current.bucket.length > 0;
        const cat = TOWN_CATS[target.index].coat;
        setDialog({
          speaker: "แมว",
          text: DECOR_LINES.cat,
          isJai: false,
          choices: hasFish ? [{ id: "cat-feed", label: FISH_BOOK_TEXT.feedButton }, ...close] : close,
          ...(hasFish ? { cat } : {}),
        });
        return;
      }
      if (target.kind === "folk") {
        const i = target.index;
        const nextFolk = folkRef.current.slice();
        nextFolk[i] = { ...nextFolk[i], paused: true, walker: faceToward(nextFolk[i].walker, playerRef.current.tile) };
        folkRef.current = nextFolk;
        setHero({ ...freeRef.current, facing: faceToward(playerRef.current, nextFolk[i].walker.tile).facing });
        const id = FOLK[i].id;
        const turn = folkTurnRef.current[id] ?? 0;
        folkTurnRef.current[id] = turn + 1;
        const talk = talkWith(lanternQuestRef.current, id, envRef.current.time, turn);
        changeLanternQuest(talk.next);
        openTalk(FOLK[i].name, talk.pages, talk.ask, i);
        return;
      }
      if (target.kind === "notice-board") {
        // Bug Hunt offer: closing the box (Esc, B, ✕) means "ไม่รับ".
        setQuestPhase((p) => questNext(p, "open"));
        setDialog({
          speaker: "บอร์ดประกาศ",
          text: BUG_HUNT_OFFER.text,
          isJai: false,
          choices: [
            { id: "quest-yes", label: BUG_HUNT_OFFER.yes },
            // The first time the drill comes by itself; later only for who asks.
            ...(isDrilled() ? [{ id: "quest-teach" as const, label: DRILL_TEXT.offer }] : []),
            { id: "close", label: BUG_HUNT_OFFER.no },
          ],
          quest: true,
        });
        return;
      }
      if (target.kind === "quest-board") {
        // Its own window, beside the shop (Owner, 2026-12-17).
        autoRef.current = null;
        heldRef.current = [];
        townAudio.play("menu");
        onOpenSectionRef.current?.("quest");
        return;
      }
      const b = target.building;
      // A door also opens from beside or below it: the hero turns to it.
      setHero({ ...freeRef.current, facing: "up" });
      // Owner 2026-12-24: "เปิดประตูจะมีแอนิเมชั่นเดินเข้าแล้วเปลี่ยนแมปเป็นแกลอรี่",
      // and "อยากให้ทุกอาคารนอกจากบ้านจ๋ายเข้าไปได้จริง".
      if ((b.id === GALLERY_BUILDING_ID || b.id === TAROT_ROOM_ID || isInteriorId(b.id)) && onEnterBuildingRef.current && artRef.current) {
        if (dialogRef.current) closeDialog();
        setMenuOpen(false);
        setGuideOpen(false);
        setHeroMenuOpen(false);
        autoRef.current = null;
        heldRef.current = [];
        stickRef.current = null;
        stickDirRef.current = null;
        attackRef.current = null;
        attackQueuedRef.current = false;
        townAudio.play("menu");
        if (reducedRef.current) {
          enterBuilding(artRef.current, b);
          return;
        }
        // Opened from the town map, outside the door's zone: only the iris.
        doorRef.current = { kind: "in", building: b, start: null, skip: !doorZone(b, heroTile(freeRef.current)) };
        return;
      }
      if (b.section && onOpenSectionRef.current) {
        autoRef.current = null;
        heldRef.current = [];
        townAudio.play("menu");
        onOpenSectionRef.current(b.section as TownSectionId);
        return;
      }
      const text = DECOR_LINES.house;
      setDialog({ speaker: b.nameTh, text, isJai: false, choices: close });
    },
    [changeLanternQuest, closeDialog, enterBuilding, fishAtPond, isDrilled, lanternQuestRef, openJaiLine, openTalk, refreshFish, setHero],
  );

  const computeWantedNick = useCallback(() => {
    const keep = readKeep();
    const book = readFishBook();
    let bugRaw: string | null = null;
    try {
      bugRaw = window.localStorage.getItem(BUG_HUNT_KEY);
    } catch {
      bugRaw = null;
    }
    const id = nicknameOf({
      catFriend: CATS.some((c) => isFriend(keep, c)),
      rareFish: hasRareFish(book),
      bugStars: bestStars(parseRecords(bugRaw)),
      stamps: stampBookRef.current.earned.length,
    });
    return nicknameCopy[id];
  }, []);

  const startFeast = useCallback(
    (what: "festival" | "card" | "lantern" | "poster" | "reveal") => {
      setOpenBook(null);
      setQuestBookOpen(false);
      if (what === "poster" || what === "reveal") setWantedNick(computeWantedNick());
      if (what === "lantern") setLanternOpening(!lanternQuestRef.current.revealed);
      setFeast(what);
      townAudio.play("open");
    },
    [computeWantedNick, lanternQuestRef],
  );

  const runChoice = useCallback(
    (c: DialogChoice) => {
      const d = dialogRef.current;
      if (c.id === "more") openJaiLine();
      else if (c.id === "cat-feed" && d?.cat) {
        const cat = d.cat;
        refreshFish();
        setDialog(null);
        townAudio.play("open");
        setFishBook({ feed: cat, back: null });
      } else if (c.id === "talk-next" && d?.rest?.length) {
        townAudio.play("menu");
        openTalk(d.speaker, d.rest, d.ask ?? null, d.folk, d.isJai);
      } else if (c.id === "talk-yes") {
        if (d?.ask === "light") {
          changeLanternQuest(lightLanterns(lanternQuestRef.current));
          closeDialog();
          startFeast("lantern");
        } else if (d?.ask === "pond") {
          fishAtPond();
        } else if (d?.ask === "rod") {
          rodRef.current = true;
          try {
            window.localStorage.setItem(ROD_KEY, "1");
          } catch {
            // Private mode: rodRef still keeps it for this visit.
          }
          townAudio.play("fanfare");
          setChoiceIndex(0);
          setDialog({
            speaker: questCopy.rod.gotTitle,
            text: questCopy.rod.got,
            isJai: false,
            item: "rod",
            ask: "cast",
            choices: [{ id: "talk-yes", label: questCopy.rod.go }],
          });
        } else if (d?.ask === "cast") {
          closeDialog();
          startFishing(lanternQuestRef.current.lit);
        } else if (d?.ask === "fish") {
          goFishing();
        } else if (d?.ask === "accept" && d.folk !== undefined) {
          const res = answerYes(lanternQuestRef.current, FOLK[d.folk].id);
          changeLanternQuest(res.next);
          if (res.ask === "fish" && res.pages.length === 0) {
            goFishing();
          } else if (res.pages.length > 0) {
            townAudio.play("menu");
            openTalk(d.speaker, res.pages, res.ask, d.folk, d.isJai);
          } else closeDialog();
        } else closeDialog();
      } else if (c.id === "talk-no") {
        if (d?.ask === "accept" && d.folk !== undefined) {
          const lines = answerNo(FOLK[d.folk].id);
          if (lines.length > 0) {
            townAudio.play("menu");
            openTalk(d.speaker, lines, null, d.folk, d.isJai);
          } else closeDialog();
        } else closeDialog();
      } else if (c.id === "quest-yes" || c.id === "quest-teach") {
        setDialog(null);
        startQuest(c.id === "quest-teach");
      }
      else if (c.id === "next") {
        const next = nextPickerPage(d?.page ?? 0, jaiWelcome.picker.length);
        if (next === null) {
          setDialog(null);
          focusPicker();
        } else {
          townAudio.play("menu");
          openPickerPage(next);
        }
      } else if (c.id === "done") {
        // Read to the end: not a skip, so the in-town line still comes.
        townAudio.play("close");
        setDialog(null);
        focusPicker();
      } else if (c.id === "works" || c.id === "list") {
        townAudio.play("close");
        setDialog(null);
        if (afterTownLine(c.id) === "works") onOpenSectionRef.current?.("works");
        else onShowListRef.current?.();
      } else closeDialog();
    },
    [changeLanternQuest, closeDialog, fishAtPond, focusPicker, goFishing, lanternQuestRef, openJaiLine, openPickerPage, openTalk, refreshFish, startFeast, startFishing, startQuest],
  );

  // ------------------------------------------------------------ guide
  /**
   * Focus goes back to the game after a menu or panel closes, and after a
   * mouse or touch press on one of its buttons, so Enter talks and opens
   * doors again (Owner, 2026-12-17: "กด enter แล้วมันชอบไปค้างกรอบเหลืองที่
   * ปุ่มล่าสุด"). Keyboard users keep Tab to reach the menu.
   */
  const focusGame = useCallback(() => {
    window.setTimeout(() => canvasRef.current?.focus({ preventScroll: true }), 0);
  }, []);

  const restoreOpenerOrGame = useCallback(() => {
    const toMenu = returnToMenuToggleRef.current;
    const el = openerRef.current;
    returnToMenuToggleRef.current = false;
    openerRef.current = null;
    if (!toMenu && !el) return false;
    window.setTimeout(() => {
      if (toMenu && restoreFocus(menuToggleRef.current)) return;
      if (el && restoreFocus(el)) return;
      canvasRef.current?.focus({ preventScroll: true });
    }, 0);
    return true;
  }, []);

  const closeGuide = useCallback(() => {
    townAudio.play("menu");
    setGuideOpen(false);
    if (!restoreOpenerOrGame()) focusGame();
  }, [focusGame, restoreOpenerOrGame]);

  /** The town map ("ผังเมือง"): each building, what it is for, and a walk there. */
  const openGuide = useCallback((fromKeyboard = false) => {
    if (doorRef.current) return;
    if (dialogRef.current) closeDialog();
    autoRef.current = null;
    heldRef.current = [];
    focusPanelRef.current = fromKeyboard;
    if (fromKeyboard) captureOpener();
    else {
      returnToMenuToggleRef.current = false;
      openerRef.current = null;
    }
    setMenuOpen(false);
    setHeroMenuOpen(false);
    setGuideOpen(true);
    townAudio.play("menu");
    if (!fromKeyboard) focusGame();
  }, [captureOpener, closeDialog, focusGame]);

  // ------------------------------------------------------- character menu
  // Switching keeps the hero's tile and facing; only the sprite and the
  // B attack change. Walking goes on while the menu is open.
  const closeHeroMenu = useCallback(() => {
    townAudio.play("menu");
    setHeroMenuOpen(false);
    if (!restoreOpenerOrGame()) focusGame();
  }, [focusGame, restoreOpenerOrGame]);

  const openHeroMenu = useCallback((fromKeyboard = false) => {
    if (doorRef.current) return;
    focusPanelRef.current = fromKeyboard;
    if (fromKeyboard) captureOpener();
    else {
      returnToMenuToggleRef.current = false;
      openerRef.current = null;
    }
    setMenuOpen(false);
    setGuideOpen(false);
    setHeroMenuOpen(true);
    townAudio.play("menu");
    if (!fromKeyboard) focusGame();
  }, [captureOpener, focusGame]);

  // ----------------------------------------------------------------- menu
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    focusGame();
  }, [focusGame]);

  /** The menu button: opens or closes the list; from the keyboard, focus moves into it. */
  const toggleMenu = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (doorRef.current) return;
      const fromKeyboard = e.detail === 0;
      townAudio.play("menu");
      if (menuOpenRef.current) {
        closeMenu();
        return;
      }
      setMenuOpen(true);
      if (fromKeyboard) window.setTimeout(() => menuListRef.current?.querySelector<HTMLElement>("button")?.focus(), 0);
      else focusGame();
    },
    [closeMenu, focusGame],
  );

  /** On/off items keep the menu open to show the new state; a tap gives focus back to the game. */
  const menuToggle = (act: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    act();
    if (e.detail > 0) focusGame();
  };

  // A tap or click outside the menu closes it.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuWrapRef.current && e.target instanceof Node && menuWrapRef.current.contains(e.target)) return;
      menuTapAtRef.current = performance.now();
      setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  /** Plans a path to a quest goal; NPC goals exclude the NPC and drop the final step. */
  const planWalk = useCallback((from: TilePoint, goal: QuestGoal): TilePoint[] | null => {
    const jaiAll = occupiedTiles(jaiRef.current.walker);
    const folkAll = folkTiles(folkRef.current);
    const catsAll = catTiles(catsRef.current);
    let target: TilePoint | null = null;
    let obstacles = [...jaiAll, ...folkAll];
    let dropLast = false;

    if (goal.kind === "tile") {
      target = goal.at;
    } else if (goal.kind === "building") {
      target = guideGoal(goal.id);
    } else {
      const idx = FOLK.findIndex((f) => f.id === goal.who);
      if (idx < 0) return null;
      const fw = folkRef.current[idx].walker;
      target = fw.target ?? fw.tile;
      const otherFolk = folkRef.current.filter((_, j) => j !== idx).flatMap((f) => occupiedTiles(f.walker));
      obstacles = [...jaiAll, ...otherFolk];
      dropLast = true;
    }
    if (!target) return null;
    const raw =
      findPath(from, target, makeBlocked([...obstacles, ...catsAll])) ??
      findPath(from, target, makeBlocked(obstacles));
    if (!raw) return null;
    return dropLast ? raw.slice(0, -1) : raw;
  }, []);

  const walkTo = useCallback(
    (goal: QuestGoal, buildingId?: string, retried = false) => {
      if (questActive(questRef.current) || doorRef.current) return;
      const p = playerRef.current;
      const from = p.target ?? p.tile;
      const path = planWalk(from, goal);
      if (!path) return;
      heldRef.current = [];
      townAudio.play("menu");
      autoRef.current = { goal, buildingId, path: [from, ...path], stuck: 0, retried };
      openerRef.current = null;
      returnToMenuToggleRef.current = false;
      setGuideOpen(false);
      focusGame();
    },
    [focusGame, planWalk],
  );

  const pickHero = useCallback(
    (i: number) => {
      if (!heroOpen(i, lanternQuestRef.current.lit)) return;
      townAudio.play("toggle");
      setHeroIndex(i);
      openerRef.current = null;
      returnToMenuToggleRef.current = false;
      setHeroMenuOpen(false);
      focusGame();
    },
    [focusGame, lanternQuestRef],
  );

  /** Walk the hero to a building (no warp); the guide folds away. */
  const navigateTo = useCallback(
    (buildingId: string) => {
      walkTo({ kind: "building", id: buildingId }, buildingId);
    },
    [walkTo],
  );

  const startTapTarget = useCallback(
    (target: InteractionTarget, tries = 0) => {
      if (questActive(questRef.current) || doorRef.current) return;
      const p = playerRef.current;
      const from = p.target ?? p.tile;
      if (target.kind === "building" || target.kind === "quest-board" || target.kind === "notice-board") {
        const id =
          target.kind === "building"
            ? target.building.id
            : target.kind === "quest-board"
              ? QUEST_BOARD_GUIDE_ID
              : "bughunt";
        const goal: QuestGoal = { kind: "building", id };
        const path = planWalk(from, goal);
        if (!path) return;
        heldRef.current = [];
        autoRef.current = { goal, buildingId: id, path: [from, ...path], stuck: 0, then: target, byTap: true, tries };
        return;
      }
      const jaiAll = occupiedTiles(jaiRef.current.walker);
      const folkAll = folkTiles(folkRef.current);
      const catsAll = catTiles(catsRef.current);
      let goalTiles: readonly TilePoint[];
      let obstacles: TilePoint[];
      if (target.kind === "pond") return;
      if (target.kind === "fountain") {
        goalTiles = FOUNTAIN_TILES;
        obstacles = [...jaiAll, ...folkAll];
      } else if (target.kind === "tank") {
        goalTiles = TANK_TILES;
        obstacles = [...jaiAll, ...folkAll];
      } else if (target.kind === "jai") {
        goalTiles = jaiAll;
        obstacles = folkAll;
      } else if (target.kind === "folk") {
        const fw = folkRef.current[target.index]?.walker;
        if (!fw) return;
        goalTiles = occupiedTiles(fw);
        const otherFolk = folkRef.current.filter((_, j) => j !== target.index).flatMap((f) => occupiedTiles(f.walker));
        obstacles = [...jaiAll, ...otherFolk];
      } else {
        const cw = catsRef.current[target.index]?.wander.walker;
        if (!cw) return;
        goalTiles = occupiedTiles(cw);
        obstacles = [...jaiAll, ...folkAll];
      }
      const otherCats =
        target.kind === "cat"
          ? catsRef.current.filter((_, j) => j !== target.index).flatMap((c) => occupiedTiles(c.wander.walker))
          : catsAll;
      const plan =
        standFor(goalTiles, from, makeBlocked([...obstacles, ...otherCats])) ??
        standFor(goalTiles, from, makeBlocked(obstacles));
      if (!plan) return;
      heldRef.current = [];
      autoRef.current = {
        goal: { kind: "tile", at: plan.tile },
        path: [from, ...plan.path],
        stuck: 0,
        then: target,
        byTap: true,
        tries,
      };
    },
    [planWalk],
  );
  startTapTargetRef.current = startTapTarget;

  const isAnyPanelOpen = useCallback(
    () =>
      Boolean(dialogRef.current) ||
      heroMenuOpenRef.current ||
      menuOpenRef.current ||
      guideOpenRef.current ||
      questBookOpenRef.current ||
      openBookRef.current !== null ||
      fishBookRef.current !== null,
    [],
  );

  const handleTap = useCallback(
    (clientX: number, clientY: number, wasOpen?: boolean) => {
      if (
        !playingRef.current ||
        externalPausedRef.current ||
        insideRef.current !== null ||
        doorRef.current ||
        coffeeRef.current ||
        feastRef.current !== null ||
        fishingRef.current !== null ||
        badgeRef.current
      ) {
        return;
      }
      const openNow = wasOpen ?? isAnyPanelOpen();
      if (dialogRef.current) {
        closeDialog();
        return;
      }
      if (heroMenuOpenRef.current) {
        closeHeroMenu();
        return;
      }
      if (menuOpenRef.current) {
        closeMenu();
        return;
      }
      if (guideOpenRef.current) {
        closeGuide();
        return;
      }
      if (questBookOpenRef.current) {
        setQuestBookOpen(false);
        townAudio.play("close");
        focusGame();
        return;
      }
      if (openBookRef.current !== null) {
        setOpenBook(null);
        townAudio.play("close");
        focusGame();
        return;
      }
      if (fishBookRef.current !== null) {
        setFishBook(null);
        townAudio.play("close");
        focusGame();
        return;
      }
      if (openNow || performance.now() - menuTapAtRef.current < TAP_MAX_MS) return;
      if (questActive(questRef.current) || onTouchPad(padRef.current, clientX, clientY)) return;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const view = viewRef.current;
      const point = tapToTile(clientX, clientY, rect, view.dpr, view.scale, view.cam);
      const hit = townTap(point, {
        jai: walkerPosition(jaiRef.current.walker),
        folk: folkRef.current.map((f) => walkerPosition(f.walker)),
        cats: catsRef.current.map((c) => walkerPosition(c.wander.walker)),
      });
      if (hit.kind === "target") {
        const jaiAt = occupiedTiles(jaiRef.current.walker);
        const folkAt = folkRef.current.map((f) => occupiedTiles(f.walker));
        const catAt = catsRef.current.map((c) => occupiedTiles(c.wander.walker));
        const near = findInteraction(playerRef.current, jaiAt, catAt, folkAt);
        const nearby = findNearby(playerRef.current, jaiAt, catAt, folkAt);
        if (sameTarget(hit.target, near) || sameTarget(hit.target, nearby)) {
          heldRef.current = [];
          autoRef.current = null;
          openInteraction(hit.target);
          return;
        }
        startTapTarget(hit.target, 0);
        return;
      }

      const p = playerRef.current;
      const from = p.target ?? p.tile;
      const blocked = makeBlocked([
        ...occupiedTiles(jaiRef.current.walker),
        ...folkTiles(folkRef.current),
        ...catTiles(strayCats()),
      ]);
      const plan = nearestFree(hit.tile, from, blocked, 2);
      if (!plan) return;
      heldRef.current = [];
      autoRef.current = {
        goal: { kind: "tile", at: plan.tile },
        path: [from, ...plan.path],
        stuck: 0,
        byTap: true,
      };
    },
    [
      closeDialog,
      closeGuide,
      closeHeroMenu,
      closeMenu,
      focusGame,
      isAnyPanelOpen,
      openInteraction,
      startTapTarget,
      strayCats,
    ],
  );

  const onCanvasPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointerDownRef.current = {
        point: { x: e.clientX, y: e.clientY, t: performance.now() },
        wasOpen: isAnyPanelOpen(),
      };
    },
    [isAnyPanelOpen],
  );

  const onCanvasPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      if (!down) return;
      if (isTap(down.point, { x: e.clientX, y: e.clientY, t: performance.now() })) {
        handleTap(e.clientX, e.clientY, down.wasOpen);
      }
    },
    [handleTap],
  );

  const onCanvasPointerCancel = useCallback(() => {
    pointerDownRef.current = null;
  }, []);

  /**
   * "เปิดทันที" in the town map: opens what that building holds, with no walk
   * (Jai's welcome brief, Owner 2026-12-17: "เปิดทันที" in ผังเมือง). A
   * building with a room warps into it, iris only, and leaving puts the hero at
   * that building's door (Owner, 2026-12-24).
   */
  const openNow = useCallback(
    (buildingId: string) => {
      if (questActive(questRef.current) || doorRef.current) return;
      // The tapped button leaves with the guide; the game takes focus first, so
      // a window opened here gives it back to the game when it closes.
      canvasRef.current?.focus({ preventScroll: true });
      const b = TOWN_BUILDINGS.find((x) => x.id === buildingId);
      openerRef.current = null;
      returnToMenuToggleRef.current = false;
      autoRef.current = null;
      heldRef.current = [];
      setGuideOpen(false);
      arriveRef.current(buildingId);
      // A room or a window takes focus itself (every building with a section,
      // the coffee shop included); a text box leaves it to the game.
      const opensWindow = buildingId === QUEST_BOARD_GUIDE_ID || buildingId === "jai-house" || Boolean(b?.section);
      if (!opensWindow) focusGame();
    },
    [focusGame],
  );

  /**
   * Owner 2026-12-19: "เวลากดโจมตีจะหันไปโจมตีใส่เป้าหมายที่ใกล้ที่สุดโดยอัตโนมัติ".
   * In a Bug Hunt fight, turns the hero toward the nearest awake enemy and returns
   * the facing and the unit aim; null when there is no fight or no enemy in range.
   */
  const lockOnFacing = useCallback((): { facing: Dir8; aim: { x: number; y: number } } | null => {
    const wq = worldRef.current;
    if (!wq || wq.phase === "intro" || !questFighting(questRef.current)) return null;
    const free = freeRef.current;
    const awake = (wq.boss ? [...wq.bugs, wq.boss] : wq.bugs).filter((e) => !spawning(e, questClockRef.current));
    const target = lockTarget({ x: free.x, y: free.y }, awake);
    if (!target) return null;
    const facing = dir8Toward(free, target);
    setHero({ ...free, facing });
    return { facing, aim: aimVector(free, target) };
  }, [setHero]);

  /** Start the hero's attack now (the hero stands on a tile). */
  const startAttack = useCallback(() => {
    if (doorRef.current) return;
    const now = performance.now();
    const cls = HERO_CHOICES[heroRef.current].attack;
    const catWait = cls === "cat" && catBeatRef.current ? BEAT_COOLDOWN[catBeatRef.current.beat] : CLASS_STATS[cls].cooldown;
    // Owner 2026-12-18: each class has its own cooldown (the archer's is 0.25 s).
    if (!canAttackAs(cls, now / 1000, lastAttackRef.current === null ? null : lastAttackRef.current / 1000, catWait)) return;
    // In the quest the attack ignores Jai and the cats (no "เอ๊อะ!", no cat box mid-fight).
    const inQuest = questActive(questRef.current);
    // Owner 2026-12-18: the hero attacks while walking, at any of 8 angles.
    const lock = lockOnFacing();
    const free = freeRef.current;
    const facing = lock?.facing ?? free.facing;
    const aim = lock?.aim ?? unitDir(facing);
    const origin = heroTile(free);
    const plan = planAttack(
      origin,
      facing,
      cls,
      inQuest ? [] : occupiedTiles(jaiRef.current.walker),
      inQuest ? [] : strayCats().map((c) => occupiedTiles(c.wander.walker)),
    );
    lastAttackRef.current = now;
    drillRef.current = { ...drillRef.current, swings: drillRef.current.swings + 1 };
    if (plan.kind === "cat") {
      // A cat is in the way: no attack, Jai speaks up (Owner, 2026-12-17).
      heldRef.current = [];
      townAudio.play("meow");
      setChoiceIndex(0);
      setDialog({ speaker: "จ๋าย", text: JAI_NO_CAT, isJai: true, choices: [{ id: "close", label: "ปิด" }] });
      return;
    }
    let act: Beat | "shake" | undefined;
    if (cls === "cat") {
      const prev = catBeatRef.current;
      const beat = nextBeat(prev ? prev.beat : null, prev ? (now - prev.at) / 1000 : Infinity);
      catBeatRef.current = { beat, at: now };
      act = beat;
    }
    townAudio.play(ATTACK_SFX[cls]);
    // Owner 2026-12-19: the mage's fireball flies to the first enemy and bursts there.
    const wqNow = worldRef.current;
    const flyTiles =
      cls === "mage" && wqNow && wqNow.phase !== "intro" && questFighting(questRef.current)
        ? fireballStop(plan.tiles, wqNow.boss ? [...wqNow.bugs, wqNow.boss] : wqNow.bugs)
        : plan.tiles.length;
    attackRef.current = {
      cls,
      start: now,
      facing,
      from: origin,
      at: { x: free.x, y: free.y },
      aim,
      tiles: flyTiles,
      hitsJai: plan.hitsJai,
      landed: false,
      ...(act !== undefined ? { act } : {}),
    };
  }, [lockOnFacing, strayCats]);

  useEffect(() => {
    startAttackRef.current = startAttack;
  }, [startAttack]);

  /**
   * B: closes a text box, else stops the guide's auto-walk, else attacks
   * (Owner, 2026-12-17).
   */
  const pressB = useCallback(() => {
    if (doorRef.current) return;
    if (dialogRef.current) {
      closeDialog();
      return;
    }
    if (heroMenuOpenRef.current) {
      closeHeroMenu();
      return;
    }
    if (menuOpenRef.current) {
      closeMenu();
      return;
    }
    if (autoRef.current) {
      autoRef.current = null;
      return;
    }
    if (!playingRef.current || attackRef.current) return;
    if (playerRef.current.target || dashRef.current) attackQueuedRef.current = true;
    else startAttack();
  }, [closeDialog, closeHeroMenu, closeMenu, startAttack]);

  /** The charge move (held B for 2 s, then released): a pose plus its effect from chargeRef. */
  const fireCharge = useCallback(() => {
    const facing = lockOnFacing()?.facing ?? freeRef.current.facing;
    const cls = HERO_CHOICES[heroRef.current].attack;
    const from = heroTile(freeRef.current);
    drillRef.current = { ...drillRef.current, charges: drillRef.current.charges + 1 };
    chargeRef.current = { cls, facing, from, move: chargeMove(cls, from, facing), start: questClockRef.current, applied: false };
    const now = performance.now();
    lastAttackRef.current = now;
    if (cls === "cat") catBeatRef.current = null;
    attackRef.current = {
      cls,
      start: now,
      facing,
      from,
      at: { x: freeRef.current.x, y: freeRef.current.y },
      aim: unitDir(facing),
      tiles: 0,
      hitsJai: false,
      landed: true,
      noShot: true,
      ...(cls === "cat" ? { act: "shake" as const } : {}),
    };
    addShake(fxRef.current, now / 1000, SHAKE.charge.mag, SHAKE.charge.seconds, reducedRef.current);
    heroSquashRef.current = { kind: "land", at: now / 1000, axis: "x" };
    townAudio.play("release");
    if (cls === "cat") townAudio.play("meow");
  }, [lockOnFacing]);

  useEffect(() => {
    fireChargeRef.current = fireCharge;
  }, [fireCharge]);

  /**
   * B in a fight (Owner, 2026-12-18): a tap is the class attack, held for 2 s
   * and released is the charge move. Outside a fight B is unchanged.
   */
  const bPress = useCallback(() => {
    // The coffee cutscene: B only closes Jai's text box (no attack or charge).
    if (questPausedRef.current || (coffeeRef.current && !dialogRef.current)) return;
    const idle = !dialogRef.current && !menuOpenRef.current && !heroMenuOpenRef.current && !autoRef.current;
    if (questFighting(questRef.current) && playingRef.current && idle) {
      if (bHeldRef.current === null) {
        bHeldRef.current = 0;
        chargeTickRef.current = 0;
      }
      return;
    }
    pressB();
  }, [pressB]);

  const bRelease = useCallback(() => {
    const held = bHeldRef.current;
    if (held === null) return;
    bHeldRef.current = null;
    // Pressed in a dash out of a swing, the next one still waits its turn.
    if (!questFighting(questRef.current) || (attackRef.current && !dashRef.current)) return;
    if (releaseKindAs(HERO_CHOICES[heroRef.current].attack, held) === "charge") {
      // Review #57 (a), BH-R2-1 (2026-12-18): released mid-dash, the charge waits for the landing.
      if (releaseDuringDash(dashRef.current !== null) === "queue") {
        pendingChargeRef.current = { cls: HERO_CHOICES[heroRef.current].attack, at: questClockRef.current };
      } else fireCharge();
      return;
    }
    if (held > 0.35) drillRef.current = { ...drillRef.current, early: true };
    if (playerRef.current.target || dashRef.current) attackQueuedRef.current = true;
    else startAttack();
  }, [fireCharge, startAttack]);

  /**
   * What A would act on: a door or a faced thing first, then someone close by
   * (Owner, 2026-12-26); the cat at the hero's heels only when faced and
   * nothing else is there.
   */
  const interactionNow = useCallback((): InteractionTarget | null => {
    const jaiAt = occupiedTiles(jaiRef.current.walker);
    const folkAt = questActive(questRef.current) ? [] : folkRef.current.map((f) => occupiedTiles(f.walker));
    const tiles = (cats: readonly CatState[]) => cats.map((c) => occupiedTiles(c.wander.walker));
    const first = actionTarget(playerRef.current, jaiAt, tiles(strayCats()), folkAt);
    if (first) {
      if (first.kind === "cat") {
        return { kind: "cat", index: catIndexAll(first.index, catFollows(stampBookRef.current) ? FOLLOWER : null) };
      }
      return first;
    }
    return findInteraction(playerRef.current, jaiAt, tiles(catsRef.current), folkAt);
  }, [strayCats]);

  const interact = useCallback(() => {
    if (doorRef.current) return;
    autoRef.current = null;
    const d = dialogRef.current;
    if (d) {
      if (shownRef.current < d.text.length) {
        setShownLength(d.text.length, d);
        return;
      }
      // A press meant to hurry the text can land just after its last letter: it
      // must not pick "ปิด" and shut the talk just opened (QA re-test, 2026-12-27).
      if (performance.now() - textDoneAtRef.current < TEXT_DONE_GUARD_MS) return;
      const c = d.choices[choiceIndex];
      if (c) runChoice(c);
      return;
    }
    // Mid-quest the town waits: no doors, no talk, no cats (only the exit works).
    if (questActive(questRef.current)) return;
    const target = interactionNow();
    if (target) {
      heldRef.current = [];
      openInteraction(target);
    }
  }, [choiceIndex, interactionNow, openInteraction, runChoice, setShownLength]);

  // Arriving by auto-walk: face the door and show what the building is.
  useEffect(() => {
    arriveRef.current = (buildingId: string) => {
      if (buildingId === QUEST_BOARD_GUIDE_ID) {
        openInteraction({ kind: "quest-board" });
        return;
      }
      // From the stamp book: the board that starts Bug Hunt.
      if (buildingId === "bughunt") {
        openInteraction({ kind: "notice-board" });
        return;
      }
      const b = TOWN_BUILDINGS.find((x) => x.id === buildingId);
      if (b) openInteraction({ kind: "building", building: b });
    };
  }, [openInteraction]);

  // The town map opens on first spawn; focus goes to the game, so Enter
  // talks at once.
  const startGame = useCallback(
    (i: number) => {
      if (!heroOpen(i, lanternQuestRef.current.lit)) return;
      heroRef.current = i;
      playingRef.current = true;
      setHeroIndex(i);
      setPlaying(true);
      focusPanelRef.current = false;
      // First entry: Jai's in-town line (or the town map if Jai was
      // skipped); a returning visitor gets neither (townWelcome.ts).
      const enter = onEnterTown(greetedRef.current, welcomeSkippedRef.current);
      greetedRef.current = true;
      if (dialogRef.current?.welcome === "picker") setDialog(null);
      if (enter === "guide") setGuideOpen(true);
      else if (enter === "town-line") openTownLine();
      saveTown();
      focusGame();
    },
    [focusGame, lanternQuestRef, openTownLine, saveTown],
  );

  /**
   * "เริ่มใหม่" in the menu: forget this device's save and go back to the
   * plaza and the hero select, like a first visit (so a returning visitor is
   * never stuck with an old start).
   */
  const [readyNoteOff, setReadyNoteOff] = useState(false);
  const restartTown = useCallback(() => {
    try {
      window.localStorage.removeItem(TOWN_SAVE_KEY);
      window.localStorage.removeItem(ROOM_INTRO_KEY);
      window.localStorage.removeItem(STAMP_KEY);
      window.localStorage.removeItem(BOOK_KEY);
      window.localStorage.removeItem(BEST_KEY);
      window.localStorage.removeItem(BUG_HUNT_KEY);
      window.localStorage.removeItem(SLOW_KEY);
      window.localStorage.removeItem(TAUGHT_KEY);
      window.localStorage.removeItem(DRILL_KEY);
      window.localStorage.removeItem(ROD_KEY);
    } catch {
      // Nothing stored.
    }
    rodRef.current = false;
    setReadyNoteOff(false);
    resetFishStore();
    keepRef.current = NEW_KEEP;
    setFishKeep(NEW_KEEP);
    setFishBookData(NEW_FISH_BOOK);
    setFishBook(null);
    drilledRef.current = false;
    folkTurnRef.current = {};
    runawaysRef.current = newRunaways(randRef.current);
    thiefRef.current = newThief(NEW_QUEST);
    setFishing(null);
    document.getElementById(TOWN_RETURN_STYLE_ID)?.remove();
    setStampBook((s) => ({ ...s, earned: s.review ? s.earned : [], book: NEW_BOOK }));
    resetLanternQuest();
    setQuestBookOpen(false);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast("");
    savedRef.current = null;
    greetedRef.current = false;
    welcomeStartedRef.current = false;
    welcomeSkippedRef.current = false;
    autoRef.current = null;
    heldRef.current = [];
    attackRef.current = null;
    doorRef.current = null;
    // Restart can come while Jai's text box is open; do not leave him frozen.
    jaiRef.current = { ...jaiRef.current, paused: false, wait: 1.5 };
    setHero(createFreeHero(TOWN_SPAWN, "up"));
    playingRef.current = false;
    setDialog(null);
    setMenuOpen(false);
    setGuideOpen(false);
    setHeroMenuOpen(false);
    openerRef.current = null;
    returnToMenuToggleRef.current = false;
    setPlaying(false);
    townAudio.play("menu");
    focusGame();
  }, [focusGame, resetLanternQuest, setHero]);

  // ---------------------------------------------------------- stamp book
  // A game may have been won in a room, or the boss beaten: read the stamps again.
  useEffect(() => {
    if (active && inside === null && questPhase === "town") setStampBook((s) => ({ ...readBook(), ...(s.review ? { book: s.book } : {}) }));
  }, [active, inside, questPhase]);

  useEffect(() => {
    window.dispatchEvent(new Event("tinybit:stamp-change"));
  }, [stampBook.earned.length]);

  const changeBook = useCallback((next: Partial<BookSave>) => {
    const { review, book } = stampBookRef.current;
    const changed = { ...book, ...next };
    setStampBook((s) => ({ ...s, book: changed }));
    if (review) return;
    try {
      window.localStorage.setItem(BOOK_KEY, JSON.stringify(changed));
    } catch {
      // Storage is off: this visit only.
    }
  }, []);

  /** Opens the book; what was not pressed yet is pressed before the player's eyes, once. */
  const showBook = useCallback(() => {
    const { earned, book, review } = stampBookRef.current;
    captureOpener();
    setOpenBook(review ? [] : toPress(earned, book.pressed));
    setMenuOpen(false);
    townAudio.play("open");
    changeBook({ pressed: earned });
  }, [captureOpener, changeBook]);
  const closeBook = useCallback(() => {
    setOpenBook(null);
    townAudio.play("close");
    if (!restoreOpenerOrGame()) focusGame();
  }, [focusGame, restoreOpenerOrGame]);

  const closeFeast = useCallback(() => {
    setFeast(null);
    townAudio.play("close");
    if (!restoreOpenerOrGame()) focusGame();
  }, [focusGame, restoreOpenerOrGame]);

  // Back in town with a new stamp: the book opens by itself, after the walk out of the door.
  const idle = playing && active && inside === null && !loading && !covered && !dialog && !badgeOpen && !guideOpen && !heroMenuOpen && !menuOpen && questPhase === "town";
  const unpressed = !stampBook.review && toPress(stampBook.earned, stampBook.book.pressed).length > 0;
  useEffect(() => {
    if (!idle || !unpressed) return;
    const timer = window.setTimeout(showBook, 1400);
    return () => window.clearTimeout(timer);
  }, [idle, unpressed, showBook]);

  // Existing saves that lit the lanterns before the reward reveal existed see it once.
  const needsReveal = lanternQuest.lit && !lanternQuest.revealed;
  /** It could not load: not asked for again until the next visit. */
  const revealFailedRef = useRef(false);
  useEffect(() => {
    if (!idle || unpressed || !needsReveal || revealFailedRef.current) return;
    const timer = window.setTimeout(() => startFeast("reveal"), 1400);
    return () => window.clearTimeout(timer);
  }, [idle, unpressed, needsReveal, startFeast]);

  // Owner 2026-12-26: all five done is told on the map, not only in the quest book.
  const readyNote = idle && !readyNoteOff ? questBookReadyBanner(lanternQuest) : null;

  // "เริ่มใหม่" requires two presses within 4 s; disarms whenever the menu closes.
  const [restartArmed, setRestartArmed] = useState(false);
  const restartTimerRef = useRef<number | null>(null);
  const disarmRestart = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    setRestartArmed(false);
  }, []);
  useEffect(() => {
    if (!menuOpen) disarmRestart();
  }, [menuOpen, disarmRestart]);
  useEffect(
    () => () => {
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    },
    [],
  );
  const onRestartClick = useCallback(() => {
    if (!restartArmed) {
      setRestartArmed(true);
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        setRestartArmed(false);
      }, 4000);
      return;
    }
    disarmRestart();
    restartTown();
  }, [disarmRestart, restartArmed, restartTown]);

  // The list view ends the quest (the loop is stopped meanwhile) and clears
  // every fight state, so nothing (a shake, a charge, the enemies) is left
  // when the town comes back (review fix, 2026-12-18).
  useEffect(() => {
    if (!active && questRef.current !== "town") {
      heldRef.current = [];
      jaiRef.current = { ...jaiRef.current, paused: false, wait: 1.5 };
      resetCombat();
      setQuestPhase("town");
      setDialog(null);
    }
  }, [active, resetCombat]);

  // Opened from the keyboard, focus moves into the town map (first button).
  useEffect(() => {
    if (guideOpen && focusPanelRef.current) guidePanelRef.current?.querySelector<HTMLElement>("button, a")?.focus();
  }, [guideOpen]);

  // Opened from the keyboard, focus moves to the current hero.
  useEffect(() => {
    if (heroMenuOpen && focusPanelRef.current) heroMenuRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [heroMenuOpen]);

  // ----------------------------------------------------------------- input
  // The guide never blocks walking (Owner, 2026-12-17): the D-pad and the
  // arrow keys move the hero while it is open.
  const pressDir = useCallback((dir: Dir) => {
    if (doorRef.current) return;
    // Any direction from the player takes over from the auto-walk.
    autoRef.current = null;
    if (dialogRef.current) {
      const n = dialogRef.current.choices.length;
      if (dir === "up" || dir === "left") setChoiceIndex((i) => (i - 1 + n) % n);
      else setChoiceIndex((i) => (i + 1) % n);
      return;
    }
    if (coffeeRef.current) return;
    heldRef.current = [dir, ...heldRef.current.filter((d) => d !== dir)];
  }, []);

  const releaseDir = useCallback((dir: Dir) => {
    heldRef.current = heldRef.current.filter((d) => d !== dir);
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (!activeRef.current || pausedRef.current || badgeRef.current || isFormTarget(e.target) || loadingRef.current) return;
      if (isShortcut(e)) {
        // Cmd+key never sends the key's keyup on macOS, so drop what is held.
        if (e.metaKey) {
          heldRef.current = [];
          bHeldRef.current = null;
        }
        return;
      }
      const k = townKey(e);
      const onButton = e.target instanceof HTMLElement && ["BUTTON", "A"].includes(e.target.tagName);
      if (!playingRef.current) {
        // Jai's welcome on the hero select: Enter (or Z/E) reads on, Esc or
        // B skips; the arrows keep choosing the hero.
        if (dialogRef.current) {
          if (k === "escape" || k === "x" || k === "b") {
            e.preventDefault();
            closeDialog();
            return;
          }
          if ((k === "enter" || k === " " || k === "z" || k === "e") && !onButton) {
            e.preventDefault();
            if (!e.repeat) interact();
            return;
          }
        }
        if (k === "arrowleft" || k === "arrowup") {
          e.preventDefault();
          setHeroIndex((i) => stepHero(i, -1, lanternQuestRef.current.lit));
        } else if (k === "arrowright" || k === "arrowdown") {
          e.preventDefault();
          setHeroIndex((i) => stepHero(i, 1, lanternQuestRef.current.lit));
        } else if ((k === "enter" || k === " ") && !onButton && artRef.current) {
          e.preventDefault();
          startGame(heroRef.current);
        }
        return;
      }
      // The guide stays a normal panel (Tab and Enter work on its buttons)
      // but does not block walking. Esc closes a text box first, then the guide.
      if (menuOpenRef.current && k === "escape" && !dialogRef.current) {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (heroMenuOpenRef.current && !dialogRef.current) {
        if (e.key === "Tab" && isTopModal(heroMenuRef.current)) {
          trapTabKey(e, heroMenuRef.current);
          return;
        }
        if (k === "escape") {
          e.preventDefault();
          closeHeroMenu();
          return;
        }
      }
      if (guideOpenRef.current && !dialogRef.current) {
        if (e.key === "Tab" && isTopModal(guidePanelRef.current)) {
          trapTabKey(e, guidePanelRef.current);
          return;
        }
        if (k === "escape") {
          e.preventDefault();
          closeGuide();
          return;
        }
      }
      const dir = KEY_DIR[k];
      if (dir) {
        e.preventDefault();
        if (onButton) canvasRef.current?.focus({ preventScroll: true });
        if (!e.repeat || !dialogRef.current) pressDir(dir);
        return;
      }
      // Owner 2026-12-18: Shift dashes and C dodges, in a fight only.
      if ((k === "shift" || k === "c") && questFighting(questRef.current)) {
        e.preventDefault();
        if (!e.repeat) {
          if (k === "shift") dash();
          else dodge();
        }
        return;
      }
      if (k === "x" || k === "b") {
        e.preventDefault();
        if (!e.repeat) bPress();
        return;
      }
      if (k === "escape") {
        autoRef.current = null;
        if (dialogRef.current) {
          e.preventDefault();
          closeDialog();
        } else if (questPausedRef.current) {
          e.preventDefault();
          resumeQuest();
        } else if (questFighting(questRef.current)) {
          // One Esc holds the fight still instead of losing it (audit B12, 2026-12-24).
          e.preventDefault();
          pauseQuest();
        } else if (questActive(questRef.current)) {
          e.preventDefault();
          endQuest();
        }
        return;
      }
      if ((k === "enter" || k === " " || k === "z" || k === "e") && !(onButton && (k === "enter" || k === " "))) {
        e.preventDefault();
        if (!e.repeat) interact();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const key = townKey(e); // releases always count, even with a modifier
      const dir = KEY_DIR[key];
      if (dir) releaseDir(dir);
      if (key === "x" || key === "b") bRelease();
    };
    const onBlur = () => {
      heldRef.current = [];
      stickRef.current = null;
      stickDirRef.current = null; // the stick presses its direction again after a switch away
      bHeldRef.current = null;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [bPress, bRelease, closeDialog, closeGuide, closeHeroMenu, closeMenu, dash, dodge, endQuest, interact, lanternQuestRef, pauseQuest, pressDir, releaseDir, resumeQuest, startGame]);

  // ------------------------------------------------------------------ loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cpu = drawsOnCpu();
    const ctx = canvas.getContext("2d", { willReadFrequently: cpu });
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let lastDrawAt = -Infinity;
    let wasCanvasHidden = false;
    let clock = 0;
    let scale = 2;
    let dpr = 1;
    let labelUnit = 1;
    let snowW = 0;
    let snowH = 0;
    let snow = createSnow(0, 1, 1, randRef.current);
    let ground: { season: Season; art: TownArt; canvas: HTMLCanvasElement } | null = null;
    let forest: { season: Season; time: TimeOfDay; art: TownArt; canvas: HTMLCanvasElement } | null = null;
    let sized = false;
    let lastView = { x: 0, y: 0, w: 0, h: 0 };
    if (!eventsRef.current) {
      eventsRef.current = newEvents(randRef.current, eventFromSearch(window.location.search));
    }

    // `?diag=1` readout (Owner 2026-12-22: tablet flicker), shown on screen only.
    const diag = parseTownDebug(window.location.search).diag;
    const seen = { lost: 0, gpuLost: 0, gpuLostAt: null as number | null, resize: 0, hidden: 0, maxGap: 0, fps: 0 };
    const fpsWindow = { since: 0, frames: 0 };
    let skipGap = true;
    const onContextLost = () => {
      seen.lost += 1;
    };
    const onHidden = () => {
      if (document.hidden) seen.hidden += 1;
    };
    // A CPU-backed canvas may never fire `contextlost`, so a 1x1 WebGL canvas watches the GPU.
    let gpuProbe: WebGLRenderingContext | null = null;
    const onGpuLost = (e: Event) => {
      // Lets the context be restored, so that later losses are counted too.
      e.preventDefault();
      seen.gpuLost += 1;
      seen.gpuLostAt = Math.floor(performance.now() / 1000);
    };
    if (diag) {
      canvas.addEventListener("contextlost", onContextLost);
      document.addEventListener("visibilitychange", onHidden);
      const probe = document.createElement("canvas");
      probe.width = 1;
      probe.height = 1;
      probe.addEventListener("webglcontextlost", onGpuLost);
      gpuProbe = probe.getContext("webgl");
    }
    const drawDiag = () => {
      const size = Math.max(10, Math.round(12 * dpr));
      const lines = [
        `up ${Math.floor(performance.now() / 1000)}s`,
        `lost ${seen.lost}`,
        `gpu lost ${seen.gpuLost}${seen.gpuLostAt === null ? "" : ` at ${seen.gpuLostAt}s`}`,
        `resize ${seen.resize}`,
        `hidden ${seen.hidden}`,
        `max gap ${Math.round(seen.maxGap)}ms`,
        `fps ${Math.round(seen.fps)}`,
        `${canvas.width}x${canvas.height} @${scale} ${cpu ? "cpu" : "gpu"}`,
      ];
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = `${size}px monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const x = size;
      const y = Math.round(canvas.height * 0.35);
      const step = Math.round(size * 1.3);
      const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
      ctx.fillStyle = "#292d32";
      ctx.fillRect(x - size / 2, y - size / 2, width + size, lines.length * step + size);
      ctx.fillStyle = "#f4ebd8";
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * step));
      ctx.restore();
    };

    const resize = () => {
      const cssW = window.innerWidth;
      const cssH = window.innerHeight;
      const touch = window.matchMedia("(any-pointer: coarse)").matches;
      const ratio = canvasPixelRatio(cssW, cssH, window.devicePixelRatio, touch);
      const devW = Math.round(cssW * ratio);
      const devH = Math.round(cssH * ratio);
      // Assigning canvas.width clears and reallocates the picture, so skip no-op resize events.
      if (sized && ratio === dpr && canvas.width === devW && canvas.height === devH) return;
      if (sized) seen.resize += 1;
      sized = true;
      dpr = ratio;
      canvas.width = devW;
      canvas.height = devH;
      ctx.imageSmoothingEnabled = false;
      canvas.style.width = `${devW / dpr}px`;
      canvas.style.height = `${devH / dpr}px`;
      scale = townPixelScale(devW, devH, Math.min(cssW, cssH), isIPad(navigator.userAgent, navigator.maxTouchPoints));
      labelUnit = labelUnitFor(dpr, scale);
      snowW = devW / scale;
      snowH = devH / scale;
      const snowDensity = touch ? 1800 : 900;
      snow = createSnow(Math.round((snowW * snowH) / snowDensity), snowW, snowH, randRef.current);
    };
    resize();
    window.addEventListener("resize", resize);

    // Bug Hunt (BH-3): the status line, and what a hit on the enemies does.
    const showNotice = (text: string, seconds: number) => {
      noticeUntilRef.current = seconds > 0 ? questClockRef.current + seconds : 0;
      setQuestNotice(text);
    };
    const applyHit = (wq: QuestWorld, tiles: TilePoint[], dmg: number, firstOnly: boolean, facing: Dir8, burst: boolean) => {
      const reduced = reducedRef.current;
      // The boss is gone from the world after a winning hit; keep which way it faced.
      const bossFace = wq.boss && wq.boss.face < 0 ? -1 : 1;
      // A diagonal hit knocks back a unit step, not a longer one.
      const kv = DIR8_VEC[facing];
      const kl = Math.hypot(kv.x, kv.y);
      const res = damageTiles(wq, tiles, dmg, questClockRef.current, {
        firstOnly,
        knock: { x: kv.x / kl, y: kv.y / kl },
        reduced,
      });
      if (res.kills && !res.won) townAudio.play("bugPop");
      else if (res.hits && burst) townAudio.play("burst");
      // Game feel: sparks where each hit lands, a pop of pixel bits for each kill, a hit stop.
      const t = performance.now() / 1000;
      const fx = fxRef.current;
      // BH-R2-5: the boss changes phase (roar, rings, shake, Jai flinches) or a swing is blocked.
      if (res.shiftedTo && wq.boss) {
        townAudio.play("roar");
        addShake(fx, t, SHAKE.shift.mag, SHAKE.shift.seconds, reduced);
        shiftRings(fx, wq.boss.x * TOWN_TILE + TOWN_TILE / 2, wq.boss.y * TOWN_TILE + TOWN_TILE / 2, t, reduced);
        jaiQuestRef.current.reaction = { kind: "flinch", at: t };
      }
      for (const bp of res.blocked) {
        blockedSparks(fx, bp.x * TOWN_TILE + TOWN_TILE / 2, bp.y * TOWN_TILE + TOWN_TILE / 2, t, randRef.current, reduced);
        if (t - lastTinkRef.current >= TINK_MIN_GAP) {
          lastTinkRef.current = t;
          townAudio.play("tink");
        }
      }
      for (const pt of res.points) {
        const boss = pt.kind === "boss";
        const x = pt.x * TOWN_TILE + TOWN_TILE / 2;
        const y = pt.y * TOWN_TILE + (boss ? 4 : 7);
        hitSparks(fx, x, y, t, randRef.current, boss, reduced);
        if (pt.killed) deathPop(fx, x, y, t, randRef.current, enemyColors(pt.kind), reduced);
      }
      if (res.hits) hitStop(fx, t, res.won ? HITSTOP.bossDown : dmg >= DAMAGE.charge ? HITSTOP.charge : res.kills ? HITSTOP.kill : HITSTOP.hit, reduced);
      if (res.kills && !res.won && !jaiQuestRef.current.reaction) jaiQuestRef.current.reaction = { kind: "cheer", at: t };
      if (res.won) {
        bHeldRef.current = null;
        setQuestPhase((q) => questNext(q, "win"));
        const { start, hits } = bossRunRef.current;
        const run = { seconds: Math.round(questClockRef.current - start), hits };
        setWonRun(run);
        try {
          const kept = withRun(parseRecords(window.localStorage.getItem(BUG_HUNT_KEY)), HERO_CHOICES[heroRef.current].attack, run);
          setRecords(kept);
          window.localStorage.setItem(BUG_HUNT_KEY, JSON.stringify(kept));
        } catch {
          setRecords((r) => withRun(r, HERO_CHOICES[heroRef.current].attack, run));
        }
        showNotice("", 0);
        townAudio.play("fanfare");
        const bossPt = res.points.find((p) => p.kind === "boss");
        if (bossPt) startBossDeath(fx, bossPt.x * TOWN_TILE + TOWN_TILE / 2, bossPt.y * TOWN_TILE + TOWN_TILE / 2, bossFace, t);
        if (res.points.some((p) => p.killed && p.kind !== "boss")) townAudio.play("bugPop");
        jaiTagRef.current = { text: JAI_WIN_TAG, until: performance.now() + 3000 };
        addShake(fx, t, SHAKE.bossDown.mag, SHAKE.bossDown.seconds, reduced);
        // Jai runs over to the hero and celebrates.
        const jq = jaiQuestRef.current;
        jq.reaction = { kind: "celebrate", at: t };
        const jw = jaiRef.current.walker;
        const spot = rushSpot(playerRef.current.tile, jw.target ?? jw.tile, makeBlocked(heroTiles(freeRef.current)));
        jq.path = spot?.path ?? [];
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = frameSeconds(now, last);
      if (skipGap) {
        fpsWindow.since = now;
        fpsWindow.frames = 0;
      } else {
        seen.maxGap = Math.max(seen.maxGap, now - last);
        fpsWindow.frames += 1;
        const span = now - fpsWindow.since;
        if (span >= 1000) {
          seen.fps = (fpsWindow.frames * 1000) / span;
          fpsWindow.since = now;
          fpsWindow.frames = 0;
        }
      }
      skipGap = false;
      last = now;
      const reduced = reducedRef.current;
      if (!reduced) clock += dt;

      if (playingRef.current) {
        const jai = jaiRef.current;
        // Jai and the cats are solid (Owner, 2026-12-17: "ไม่ควรเดินทะลุแมวได้").
        const inQuest = questActive(questRef.current);
        // Mid-quest the cats step aside for the hero (the fight is the whole town).
        const follows = !inQuest && catFollows(stampBookRef.current);
        // A townsperson back from a fight on the hero's own tile must not pin the hero there.
        const under = heroTiles(freeRef.current);
        const folkAt = inQuest ? [] : folkTiles(folkRef.current).filter((f) => !under.some((h) => h.x === f.x && h.y === f.y));
        const blockedForPlayer = makeBlocked(
          inQuest ? occupiedTiles(jai.walker) : [...occupiedTiles(jai.walker), ...catTiles(strayCats()), ...folkAt],
        );
        const atk = attackRef.current;
        const posing =
          atk !== null &&
          now - atk.start < (atk.cls === "cat" && atk.act === "shake" ? SHAKE_SECONDS : ATTACKS[atk.cls].pose) * 1000;
        const defeated = questRef.current === "defeat";
        const sceneNow = now / 1000;
        // The fight holds still while anything is open over it (review fix) and during a hit stop.
        const frozen =
          inQuest &&
          questFrozen({
            dialog: Boolean(dialogRef.current),
            pageWindow: pausedRef.current,
            badge: badgeRef.current,
            menu: menuOpenRef.current,
            heroMenu: heroMenuOpenRef.current,
            guide: guideOpenRef.current,
            cutscene: Boolean(coffeeRef.current),
            paused: questPausedRef.current,
          });
        const hitStopped = inQuest && stopped(fxRef.current, sceneNow);
        // Owner 2026-12-18: a perfect dodge slows the fight (not the effects clock or the music).
        const pace = inQuest && questSlowRef.current ? FIGHT_SLOW : 1;
        const gameDt = frozen || hitStopped ? 0 : inQuest ? dt * pace * timeScale(sceneNow, slowUntilRef.current) : dt;
        // The hero's own swings run on real time: hold them back too while the fight is paused or slowed.
        const lag = questPausedRef.current ? dt * 1000 : dt * (1 - pace) * 1000;
        if (lag > 0) {
          if (lastAttackRef.current !== null) lastAttackRef.current += lag;
          if (attackRef.current) attackRef.current = { ...attackRef.current, start: attackRef.current.start + lag };
        }
        const paused = Boolean(dialogRef.current) || posing || defeated || frozen;
        // The attack pose no longer stops the hero (Owner 2026-12-18: "ตอนเดินให้โจมตีขณะเดินได้ด้วย").
        const heroHalt = Boolean(dialogRef.current) || Boolean(doorRef.current) || defeated || frozen;
        // The cutscene's own sparks keep moving while the fight is held still.
        stepFx(fxRef.current, sceneNow, frozen && !coffeeRef.current ? 0 : dt);
        // The beaten boss keeps bursting after the world is "won" (stepWorld is not running then).
        if (fxRef.current.bossDeath) {
          const bursts = stepBossDeath(fxRef.current, sceneNow, randRef.current, reduced);
          for (let i = 0; i < bursts; i++) townAudio.play("burst");
        }
        if (inQuest) {
          // Quest timers run on the loop's dt, so they stop with the loop.
          questClockRef.current += gameDt;
          if (bHeldRef.current !== null && !paused) {
            const before = bHeldRef.current;
            bHeldRef.current += gameDt;
            const held = bHeldRef.current;
            // The charge rises in pitch every 0.25 s and "tings" at 2 s; it stops with the button.
            const heldCls = HERO_CHOICES[heroRef.current].attack;
            const full = CLASS_STATS[heldCls].chargeSeconds;
            if (before < full && held >= full) townAudio.play("chargeDing");
            else if (held < full && held > 0.25 && Math.floor(held / 0.25) > chargeTickRef.current) {
              chargeTickRef.current = Math.floor(held / 0.25);
              townAudio.chargeTick(chargeRatioAs(heldCls, held));
            }
          }
        }
        // Enemies: wave 1 starts with the quest, then the boss intro and wave 2.
        if (questFighting(questRef.current) && !frozen && !drillOnRef.current) {
          const qnow = questClockRef.current;
          let world = worldRef.current;
          if (!world) {
            const h = playerRef.current;
            world = worldRef.current = startWave1(
              qnow,
              h.target ?? h.tile,
              randRef.current,
              occupiedTiles(jai.walker),
              BOSS_HP_FOR[HERO_CHOICES[heroRef.current].attack],
            );
            showNotice(`จ๋าย: ${JAI_BEATS.wave1}`, 3.5);
            jaiTagRef.current = { text: JAI_BEATS.wave1Tag, until: now + 2500 };
            jaiQuestRef.current.reaction = { kind: "flinch", at: sceneNow };
          }
          // New enemies never appear on Jai either (the boss and the leaks come mid-fight).
          world.keepClear = occupiedTiles(jaiRef.current.walker);
          // Owner 2026-12-18: the warrior's shield regrows (one per 8 s without a hit).
          guardRef.current = regenGuard(guardRef.current, qnow);
          syncShieldsRef.current();
          const evs = stepWorld(world, { x: freeRef.current.x, y: freeRef.current.y }, qnow, gameDt);
          const src: HitSource = evs.includes("bossTouch") ? "boss" : "bug";
          for (const ev of evs) {
            if (ev === "hurt") hurtHeroRef.current(src);
            else if (ev === "crash" && world.boss) {
              // The charge hit a wall: debris, a heavier shake, a thud.
              const b = world.boss;
              crashDebris(fxRef.current, b.x * TOWN_TILE + TOWN_TILE / 2 + b.dx * 10, b.y * TOWN_TILE + 8 + b.dy * 8, sceneNow, randRef.current, reduced);
              addShake(fxRef.current, sceneNow, SHAKE.crash.mag, SHAKE.crash.seconds, reduced);
              townAudio.play("burst");
              if (!jaiQuestRef.current.reaction) jaiQuestRef.current.reaction = { kind: "cheer", at: sceneNow };
            } else if (ev === "stomp") {
              townAudio.play("stomp");
            } else if (ev === "shiftPoint") {
              jaiQuestRef.current.reaction = { kind: "point", at: sceneNow };
            } else if (ev === "toIntro") {
              setQuestPhase((q) => questNext(q, "advance"));
              showNotice(BANNER_WARNING, INTRO_SECONDS);
              addShake(fxRef.current, sceneNow, SHAKE.intro.mag, SHAKE.intro.seconds, reduced);
              jaiQuestRef.current.reaction = { kind: "flinch", at: sceneNow };
              townAudio.play("burst");
            } else if (ev === "toWave2") {
              setQuestPhase((q) => questNext(q, "advance"));
              bossRunRef.current = { start: qnow, hits: 0 };
              showNotice(`จ๋าย: ${jaiBossTip(CLASS_STATS[HERO_CHOICES[heroRef.current].attack].chargeSeconds, playsByTouch())}`, 7);
              jaiTagRef.current = { text: JAI_BEATS.wave1Tag, until: now + 2500 };
              jaiQuestRef.current.reaction = { kind: "point", at: sceneNow };
            }
          }
          // Jai points at the boss each time it winds up a charge.
          const bm = world.boss?.mode ?? null;
          if ((bm === "telegraph" || bm === "reaim") && jaiQuestRef.current.bossMode !== bm && jaiQuestRef.current.reaction?.kind !== "flinch") {
            jaiQuestRef.current.reaction = { kind: "point", at: sceneNow };
          }
          jaiQuestRef.current.bossMode = bm;
        }
        if (questFighting(questRef.current) && !frozen) {
          // Also in Jai's drill, before there is a world to hit.
          const world = worldRef.current;
          const chg = chargeRef.current;
          const hitAt = chg?.move.kind === "stampede" ? STAMPEDE_HIT_AT : 0.2;
          if (chg && !chg.applied && questClockRef.current - chg.start >= hitAt) {
            chg.applied = true;
            const tiles = chg.move.tiles;
            // Each class lands differently: the mage's blast explodes, the wave and arrows throw sparks.
            if (chg.move.kind === "blast" && tiles.length) {
              const cx = tiles.reduce((a, t) => a + t.x, 0) / tiles.length;
              const cy = tiles.reduce((a, t) => a + t.y, 0) / tiles.length;
              explosion(fxRef.current, (cx + 0.5) * TOWN_TILE, (cy + 0.5) * TOWN_TILE, sceneNow, randRef.current, reduced);
              addShake(fxRef.current, sceneNow, SHAKE.crash.mag * 0.7, SHAKE.charge.seconds * 1.5, reduced);
            }
            if (world && world.phase !== "intro") applyHit(world, tiles, DAMAGE.charge * CLASS_STATS[chg.cls].damageMul, false, chg.facing, true);
          }
        }
        // Charge build-up: motes gather at the hero while B is held.
        const heldNow = bHeldRef.current;
        if (heldNow !== null && heldNow > 0.25 && questFighting(questRef.current) && !paused && !hitStopped) {
          const hp = { x: freeRef.current.x, y: freeRef.current.y };
          chargeMotes(
            fxRef.current,
            hp.x * TOWN_TILE + TOWN_TILE / 2,
            hp.y * TOWN_TILE + 8,
            sceneNow,
            randRef.current,
            CLASS_FX[HERO_CHOICES[heroRef.current].attack],
            chargeRatioAs(HERO_CHOICES[heroRef.current].attack, heldNow) >= 1,
            reduced,
          );
        }
        if (noticeUntilRef.current > 0 && questClockRef.current >= noticeUntilRef.current) {
          noticeUntilRef.current = 0;
          setQuestNotice("");
        }
        // Owner 2026-12-18: the hero walks at any angle ("ฮีโร่เดินในแนวเฉียงได้") and
        // keeps walking, slower, during the attack pose ("โจมตีขณะเดินได้ด้วย").
        const stepDt = inQuest ? gameDt : dt;
        const beforeFree = freeRef.current;
        const dash = dashRef.current;
        let tick: DashTick | null = null;
        let dashMoved = false;
        if (pendingChargeRef.current && !dash) pendingChargeRef.current = null;
        if (dash) {
          // A dash slides along its direction up to its length and lands, or
          // lands early when the way ahead is blocked (Jai can walk into the
          // dash path). The hero's own swing does not hold it back. Every way
          // out resets the dash pose (review fixes, 2026-12-18 repair).
          if (!inQuest || (heroHalt && !frozen)) {
            tick = { kind: "stop" };
          } else if (stepDt <= 0) {
            tick = { kind: "run", want: null };
          } else {
            const res = dashStep(beforeFree, dash.dir, dash.kind === "dash" ? DASH_SPEED : DODGE_SPEED, dash.left, stepDt, blockedForPlayer);
            setHero(res.hero);
            dash.left = res.left;
            dashMoved = true;
            tick = res.done ? { kind: "land" } : { kind: "run", want: null };
          }
          if (tick.kind !== "run") {
            dashRef.current = null;
            heroSquashRef.current = { kind: "land", at: tick.kind === "land" ? sceneNow : -Infinity, axis: "x" };
            if (tick.kind === "stop") setHero({ ...freeRef.current, vx: 0, vy: 0 });
            if (tick.kind === "land") {
              // Landing: a squash and a puff of dust.
              const lp = { x: freeRef.current.x, y: freeRef.current.y };
              addSparks(
                fxRef.current,
                lp.x * TOWN_TILE + TOWN_TILE / 2,
                lp.y * TOWN_TILE + TOWN_TILE - 3,
                sceneNow,
                randRef.current,
                { count: 6, colors: ["#c9b89a", "#e8dcc4"], speed: 40, life: 0.4, drag: 0.02, size: 2, ground: true },
                reduced,
              );
            }
          }
          if (pendingChargeRef.current) {
            const action = pendingChargeAction(tick, questRef.current === "defeat");
            if (action !== "keep") pendingChargeRef.current = null;
            if (action === "fire") fireChargeRef.current();
          }
        }
        // What the player asks for (stick or keys); any of it takes over from the guide's auto-walk.
        let input = heroHalt ? { x: 0, y: 0 } : heroInput();
        if (autoRef.current && (input.x !== 0 || input.y !== 0)) autoRef.current = null;
        const auto = autoRef.current;
        if (auto && !heroHalt && !dash) {
          // The auto-walk steers through the tile centres (the first is the hero's own tile).
          const f = freeRef.current;
          while (auto.path.length && Math.hypot(auto.path[0].x - f.x, auto.path[0].y - f.y) < 0.05) auto.path = auto.path.slice(1);
          const next = auto.path[0];
          if (next) {
            input = steerToward(f, next.x, next.y);
          } else {
            // Arrived at the goal.
            const doneAuto = auto;
            autoRef.current = null;
            const heroAtTile = heroTile(f);
            const g = doneAuto.goal;
            const then = doneAuto.then;
            if (g.kind === "building") {
              setHero({ ...f, facing: "up", vx: 0, vy: 0, walkClock: 0 });
              arriveRef.current(g.id);
            } else if (then && (then.kind === "fountain" || then.kind === "tank")) {
              const targetTile =
                then.kind === "fountain"
                  ? { x: TOWN_FOUNTAIN.x + Math.floor(TOWN_FOUNTAIN.w / 2), y: TOWN_FOUNTAIN.y + Math.floor(TOWN_FOUNTAIN.h / 2) }
                  : { x: TOWN_FISH_TANK.x, y: TOWN_FISH_TANK.y };
              setHero({ ...f, facing: faceToward(heroWalker(f), targetTile).facing, vx: 0, vy: 0, walkClock: 0 });
              openInteraction(then);
            } else if (then && (then.kind === "jai" || then.kind === "folk" || then.kind === "cat")) {
              const targetTile =
                then.kind === "jai"
                  ? jaiRef.current.walker.tile
                  : then.kind === "folk"
                    ? folkRef.current[then.index]?.walker.tile
                    : catsRef.current[then.index]?.wander.walker.tile;
              if (targetTile) {
                const dist = Math.max(Math.abs(targetTile.x - heroAtTile.x), Math.abs(targetTile.y - heroAtTile.y));
                if (dist <= 2) {
                  setHero({ ...f, facing: dir8Toward(heroAtTile, targetTile), vx: 0, vy: 0, walkClock: 0 });
                  openInteraction(then);
                } else if ((doneAuto.tries ?? 0) < 3) {
                  startTapTargetRef.current(then, (doneAuto.tries ?? 0) + 1);
                } else {
                  setHero({ ...f, vx: 0, vy: 0, walkClock: 0 });
                }
              } else {
                setHero({ ...f, vx: 0, vy: 0, walkClock: 0 });
              }
            } else if (g.kind === "tile") {
              setHero({ ...f, vx: 0, vy: 0, walkClock: 0 });
            } else if (g.kind === "folk") {
              const idx = FOLK.findIndex((x) => x.id === g.who);
              if (idx >= 0) {
                const ft = folkRef.current[idx].walker.tile;
                const dist = Math.abs(ft.x - heroAtTile.x) + Math.abs(ft.y - heroAtTile.y);
                if (dist === 1) {
                  const dir = dir8Toward(heroAtTile, ft);
                  setHero({ ...f, facing: dir, vx: 0, vy: 0, walkClock: 0 });
                  openInteraction({ kind: "folk", index: idx });
                } else if (!doneAuto.retried) {
                  walkTo(g, undefined, true);
                } else {
                  setHero({ ...f, vx: 0, vy: 0, walkClock: 0 });
                }
              }
            }
          }
        }
        if (!dashMoved) {
          setHero(stepFreeHero(freeRef.current, input, stepDt, blockedForPlayer, { speedFactor: posing ? ATTACK_MOVE_FACTOR : 1 }));
        }
        const after = freeRef.current;
        if (drillOnRef.current && !dashMoved && (input.x !== 0 || input.y !== 0)) {
          drillRef.current = { ...drillRef.current, walked: drillRef.current.walked + Math.hypot(after.x - beforeFree.x, after.y - beforeFree.y) };
        }
        if (dash?.kind === "dash" && tick?.kind === "run" && dashMoved && !reduced && now - dustRef.current.last > 40) {
          dustRef.current.last = now;
          dustRef.current.puffs.push({ x: beforeFree.x, y: beforeFree.y, born: now });
          // Afterimages trail the dash.
          addGhost(fxRef.current, { x: beforeFree.x * TOWN_TILE, y: beforeFree.y * TOWN_TILE, facing: beforeFree.facing, walkClock: beforeFree.walkClock }, sceneNow, reduced);
        }
        const tileBefore = heroTile(beforeFree);
        const tileAfter = heroTile(after);
        const tileChanged = tileAfter.x !== tileBefore.x || tileAfter.y !== tileBefore.y;
        if (tileChanged || after.facing !== beforeFree.facing) saveTown();
        if (tileChanged) {
          stepCountRef.current += 1;
          if (stepCountRef.current % 2 === 0) townAudio.play("step");
        }
        if (
          !inQuest &&
          !dialogRef.current &&
          !menuOpenRef.current &&
          !heroMenuOpenRef.current &&
          !guideOpenRef.current &&
          !pausedRef.current &&
          !doorRef.current
        ) {
          runawaysRef.current ??= newRunaways(randRef.current);
          thiefRef.current ??= newThief(lanternQuestRef.current);
          const qNow = lanternQuestRef.current;
          const activeFlowers =
            qNow.accepted.includes("flowers") && !qNow.done.includes("flowers")
              ? FLOWER_SPOTS.filter((s) => !qNow.flowers.includes(s))
              : [];
          const heroView = {
            x: after.x,
            y: after.y,
            facing: after.facing,
            moving: Math.hypot(after.vx, after.vy) > 0.05,
          };
          const blockedEntities = makeBlocked([
            ...occupiedTiles(jaiRef.current.walker),
            ...catTiles(catsRef.current),
            ...folkTiles(folkRef.current),
          ]);
          const rRes = stepRunaways(
            runawaysRef.current,
            activeFlowers,
            heroView,
            dt,
            blockedEntities,
            randRef.current,
            Boolean(autoRef.current),
          );
          runawaysRef.current = rRes.state;
          if (rRes.event === "flee") townAudio.play("dash");
          if (rRes.event === "wrong") showToast(questCopy.ui.x10);
          if (rRes.caught) {
            const nextQ = pickFlower(lanternQuestRef.current, rRes.caught);
            if (nextQ !== lanternQuestRef.current) {
              changeLanternQuest(nextQ);
              townAudio.play("tampDown");
              const left = FLOWER_SPOTS.length - nextQ.flowers.length;
              showToast(left > 0 ? questCopy.ui.x3(left) : questCopy.ui.x4);
            }
          }
          const tRes = stepThief(
            thiefRef.current,
            lanternQuestRef.current,
            heroView,
            dt,
            blockedEntities,
            randRef.current,
          );
          thiefRef.current = tRes.state;
          if (tRes.event === "pop" || tRes.event === "caught") townAudio.play("meow");
          if (tRes.take) {
            const nextQ = takeInvite(lanternQuestRef.current, tRes.take);
            if (nextQ !== lanternQuestRef.current) {
              changeLanternQuest(nextQ);
              const left = INVITE_SPOTS.length - nextQ.invites.length;
              if (tRes.take === "bag" && tRes.event === "caught") {
                openTalkRef.current("???", [questCopy.ui.x11, questCopy.ui.x12, questCopy.ui.x13, questCopy.ui.x1], null);
              } else {
                showToast(left > 0 ? questCopy.ui.x2(left) : questCopy.ui.x1);
              }
            }
          }
        }
        if (autoRef.current && (input.x !== 0 || input.y !== 0)) {
          // Jai or a cat is in the way (the hero does not move): wait a moment,
          // then go around (or keep waiting when there is no way around).
          if (stepDt > 0 && Math.hypot(after.x - beforeFree.x, after.y - beforeFree.y) < 0.001) {
            autoRef.current.stuck += dt;
            if (autoRef.current.stuck > 0.6) {
              const replan = planWalk(tileAfter, autoRef.current.goal);
              if (replan) autoRef.current = { ...autoRef.current, path: [tileAfter, ...replan], stuck: 0 };
              else autoRef.current.stuck = 0;
            }
          } else autoRef.current.stuck = 0;
        } else if (autoRef.current) {
          autoRef.current.stuck = 0;
        }
        // B pressed during a dash: attack once it has landed (a queued attack
        // never cuts a dash short) and the last swing's wait is over. Walking no longer delays an attack.
        const curCls = HERO_CHOICES[heroRef.current].attack;
        const curWait =
          curCls === "cat" && catBeatRef.current ? BEAT_COOLDOWN[catBeatRef.current.beat] : CLASS_STATS[curCls].cooldown;
        const swingReady =
          !attackRef.current &&
          canAttackAs(curCls, now / 1000, lastAttackRef.current === null ? null : lastAttackRef.current / 1000, curWait);
        if (attackQueuedRef.current && !dashRef.current && swingReady) {
          attackQueuedRef.current = false;
          if (!dialogRef.current && !autoRef.current) startAttackRef.current();
        }
        // The shot lands: Jai says "เอ๊อะ!" and looks at the hero.
        const live = attackRef.current;
        if (live) {
          const t = (now - live.start) / 1000;
          const arrive = attackArrival(live.cls, live.tiles);
          if (!live.landed && t >= arrive) {
            live.landed = true;
            if (live.cls === "mage") townAudio.play("burst");
            const wq = worldRef.current;
            if (wq && wq.phase !== "intro" && questFighting(questRef.current)) {
              const tiles = attackTiles(live.from, live.facing, ATTACKS[live.cls].range).slice(0, live.tiles);
              // Owner 2026-12-18: the mage hits for double; the archer's arrows pierce every enemy on their path.
              const stats = CLASS_STATS[live.cls];
              const dmg = DAMAGE.normal * stats.damageMul;
              switch (live.cls) {
                case "warrior":
                  // Owner 2026-12-19: the sword reaches a little further, from the hero's real position.
                  applyHit(wq, swordPoints(live.at, live.aim), dmg, true, live.facing, true);
                  break;
                case "cat": {
                  const beat: Beat = typeof live.act === "number" ? live.act : 0;
                  applyHit(wq, swordPoints(live.at, live.aim), DAMAGE.normal * BEAT_DAMAGE[beat], true, live.facing, true);
                  if (beat === 2) addShake(fxRef.current, sceneNow, SHAKE.charge.mag, SHAKE.charge.seconds, reducedRef.current);
                  break;
                }
                case "mage": {
                  // Owner 2026-12-19: the mage's normal attack is a small fireball blast, a little wider.
                  const centre = tiles[tiles.length - 1] ?? live.from;
                  applyHit(wq, fireballBlast(centre), dmg, false, live.facing, false);
                  smallExplosion(fxRef.current, (centre.x + 0.5) * TOWN_TILE, (centre.y + 0.5) * TOWN_TILE - 3, sceneNow, randRef.current, reducedRef.current);
                  break;
                }
                case "archer":
                  applyHit(wq, tiles, dmg, !stats.pierce, live.facing, true);
                  break;
              }
            }
            if (live.hitsJai) {
              townAudio.play("ouch");
              ouchUntilRef.current = now + OUCH_SECONDS * 1000;
              const jw0 = jaiRef.current.walker;
              if (!jw0.target) jaiRef.current = { ...jaiRef.current, walker: faceToward(jw0, playerRef.current.tile) };
            }
          }
          // Owner 2026-12-18: an arrow needs no wind-down, so the archer can fire again after 0.25 s.
          const liveDur = live.cls === "cat" && live.act === "shake" ? SHAKE_SECONDS : ATTACKS[live.cls].pose;
          if (t > Math.max(liveDur, arrive + (ATTACKS[live.cls].projectile === "arrow" ? 0 : 0.15))) attackRef.current = null;
        }
        // BH-R2-6: in the quest Jai also keeps off the hero's dash lane while a dash is under way.
        const dashingNow = inQuest ? dashRef.current : null;
        const blockedForJai = makeBlocked(
          dashingNow
            ? [...heroTiles(freeRef.current), ...dashLane(playerRef.current.tile, dashingNow.dir)]
            : [...heroTiles(freeRef.current), ...folkAt],
        );
        const nearTarget = inQuest
          ? null
          : findNearby(
              playerRef.current,
              occupiedTiles(jai.walker),
              [],
              folkRef.current.map((f) => occupiedTiles(f.walker)),
            );
        const autoThen = autoRef.current?.then;
        if (inQuest) {
          // Jai in the quest: walks (never warps) to a safe spot near the hero, away
          // from the bugs, then turns to watch the boss or the hero.
          const jq = jaiQuestRef.current;
          const jw = jaiRef.current.walker;
          const wq = worldRef.current;
          const threats = wq ? [...wq.bugs, ...(wq.boss ? [wq.boss] : [])] : [];
          const heroAt = { x: freeRef.current.x, y: freeRef.current.y };
          jq.think -= gameDt;
          const celebrating = jq.reaction?.kind === "celebrate";
          // Coffee (Owner, 2026-12-18): Jai runs beside the hero, then the cup flies over.
          const cf = coffeeRef.current;
          const qc = questClockRef.current;
          // The cutscene runs on scene seconds (the quest clock is frozen meanwhile).
          const cfElapsed = cf ? sceneNow - cf.start : 0;
          if (cf && heartsRef.current.left <= 0) {
            coffeeRef.current = null;
            setCutsceneOn(false);
          } else if (cf?.phase === "run") {
            const heroT = playerRef.current.tile;
            const nearHero = !jw.target && Math.max(Math.abs(jw.tile.x - heroT.x), Math.abs(jw.tile.y - heroT.y)) <= 1;
            const blockedCoffee = makeBlocked([...heroTiles(freeRef.current), ...catTiles(catsRef.current)]);
            const moved = !cf.heroAt || cf.heroAt.x !== heroT.x || cf.heroAt.y !== heroT.y;
            let noPath = false;
            if (!nearHero && (moved || (!jw.target && !jq.path.length))) {
              const spot = rushSpot(heroT, jw.target ?? jw.tile, blockedCoffee);
              cf.heroAt = heroT;
              if (spot?.path) jq.path = spot.path;
              else noPath = true;
            }
            if (nearHero || noPath || cfElapsed >= COFFEE_RUN_SECONDS) {
              // He stops (finishing a step in progress) and turns to the hero below.
              coffeeRef.current = { phase: "arrive", start: sceneNow };
              jq.path = [];
            }
          } else if (cf?.phase === "arrive") {
            if (!jw.target && cfElapsed >= COFFEE_ARRIVE_BEAT) {
              coffeeRef.current = { phase: "talk", start: sceneNow };
              setChoiceIndex(0);
              setDialog({ speaker: "จ๋าย", text: JAI_COFFEE_LINE, isJai: true, choices: [{ id: "close", label: "ปิด" }], coffee: true });
            }
          } else if (cf?.phase === "fly" && cfElapsed >= COFFEE_FLY_SECONDS) {
            heartsRef.current = healHeart(heartsRef.current, qc);
            setHeartsLeft(heartsRef.current.left);
            const hp = { x: freeRef.current.x, y: freeRef.current.y };
            addSparks(
              fxRef.current,
              hp.x * TOWN_TILE + TOWN_TILE / 2,
              hp.y * TOWN_TILE + 4,
              sceneNow,
              randRef.current,
              { count: 8, colors: ["#d99b59", "#f4ebd8"], speed: 40, life: 0.5, drag: 0.02, size: 2 },
              reduced,
            );
            townAudio.play("chargeDing");
            jq.reaction = { kind: "cheer", at: sceneNow };
            coffeeRef.current = { phase: "after", start: sceneNow };
          } else if (cf?.phase === "after" && cfElapsed >= COFFEE_AFTER_BEAT) {
            // The fight moves again.
            coffeeRef.current = null;
            setCutsceneOn(false);
          }
          const coffeeScene = Boolean(coffeeRef.current);
          if (!celebrating && !coffeeScene && jq.think <= 0 && !jw.target && !jq.path.length) {
            jq.think = JAI_THINK_SECONDS;
            const safe = jaiSafeDistance(wq?.boss?.phase);
            if (jaiNeedsMove(jw.tile, heroAt, threats, safe)) {
              const spot = pickJaiSpot(jw.tile, heroAt, threats, blockedForJai, { facing: freeRef.current.facing, safe });
              if (spot) jq.path = spot.path;
            }
          }
          if (jq.path.length || jw.target) {
            // In the cutscene Jai is the only one who moves, on real time (gameDt is 0).
            const step = followPath(jw, jq.path, coffeeScene ? dt : gameDt, blockedForJai, coffeeScene ? COFFEE_RUN_SPEED : JAI_QUEST_SPEED);
            jq.path = step.path;
            // Someone stepped into his way: think again next time.
            if (step.dir && !step.walker.target && !jw.target) jq.path = [];
            jaiRef.current = { ...jaiRef.current, walker: step.walker };
            if (!reduced && step.walker.target && now - dustRef.current.last > 60) {
              const at = walkerPosition(jw);
              dustRef.current.last = now;
              dustRef.current.puffs.push({ x: at.x, y: at.y, born: now });
            }
          } else {
            const boss = wq?.boss;
            const look = boss && jq.reaction?.kind === "point" && !coffeeScene ? { x: Math.round(boss.x), y: Math.round(boss.y) } : playerRef.current.tile;
            jaiRef.current = { ...jaiRef.current, walker: faceToward({ ...jw, walkClock: 0 }, look) };
          }
          if (jq.reaction && sceneNow - jq.reaction.at > JAI_REACTION_SECONDS[jq.reaction.kind]) jq.reaction = null;
        } else {
          const jaiWaiting = autoThen?.kind === "jai" || nearTarget?.kind === "jai";
          const stepped = stepWander(
            jaiWaiting && !jai.paused ? { ...jai, paused: true } : jai,
            dt,
            JAI_WANDER_ZONE,
            blockedForJai,
            randRef.current,
          );
          jaiRef.current = jaiWaiting && !jai.paused ? { ...stepped, paused: jai.paused } : stepped;
        }
        const people = [...heroTiles(freeRef.current), ...occupiedTiles(jaiRef.current.walker)];
        const quiet =
          !inQuest &&
          !reduced &&
          !dialogRef.current &&
          !doorRef.current &&
          !coffeeRef.current &&
          !badgeRef.current &&
          !pausedRef.current &&
          !menuOpenRef.current &&
          !heroMenuOpenRef.current &&
          !guideOpenRef.current;
        const evRes = stepEvents(
          eventsRef.current!,
          dt,
          {
            quiet,
            hero: playerRef.current.tile,
            people,
            view: lastView,
            cats: catsRef.current.map((c) => c.wander.walker),
            follower: follows ? FOLLOWER : null,
            folk: folkRef.current,
          },
          randRef.current,
        );
        eventsRef.current = evRes.state;
        folkRef.current = [...evRes.folk];
        const evFolkAt = inQuest ? [] : folkTiles(folkRef.current).filter((f) => !under.some((h) => h.x === f.x && h.y === f.y));
        // Owner 2026-12-18: "ให้แมวคอยวิ่งหลบบั๊กด้วย" - during the fight a cat near a live bug runs away.
        const fightWorld = questFighting(questRef.current) ? worldRef.current : null;
        const liveEnemies = fightWorld ? [...fightWorld.bugs, ...(fightWorld.boss ? [fightWorld.boss] : [])].filter((e) => e.hp > 0) : [];
        catsRef.current = catsRef.current.map((c, i) => {
          if (evRes.cat && evRes.cat.index === i) {
            return {
              wander: { ...c.wander, walker: evRes.cat.walker, dir: null, stepsLeft: 0, wait: 0.4 },
              scaredUntil: c.scaredUntil,
            };
          }
          const others = catsRef.current.filter((_, j) => j !== i).flatMap((o) => occupiedTiles(o.wander.walker));
          const catBlocked = makeBlocked([...people, ...others, ...evFolkAt]);
          const catDt = inQuest ? gameDt : dt;
          const fleeDir = liveEnemies.length > 0 ? catFleeDir(walkerPosition(c.wander.walker), liveEnemies, CAT_ZONE, catBlocked) : null;
          if (fleeDir) {
            const walker = stepWalker(c.wander.walker, fleeDir, catDt, catBlocked, CAT_FLEE_SPEED);
            return {
              wander: { ...c.wander, walker, dir: null, stepsLeft: 0, wait: 0.4 },
              scaredUntil: now + CAT_SCARED_SECONDS * 1000,
            };
          }
          if (follows && i === FOLLOWER) {
            const walker = followHero(c.wander.walker, playerRef.current.tile, catDt, catBlocked);
            return { wander: { ...c.wander, walker, dir: null, stepsLeft: 0, wait: 0.4 }, scaredUntil: undefined };
          }
          const wander = stepWander(c.wander, catDt, CAT_ZONE, catBlocked, randRef.current, CAT_WANDER);
          return { wander, scaredUntil: c.scaredUntil };
        });
        if (!inQuest) {
          const nearFolk =
            autoThen?.kind === "folk" ? autoThen.index : nearTarget?.kind === "folk" ? nearTarget.index : null;
          const others = [...people, ...catTiles(catsRef.current)];
          folkRef.current = stepFolk(
            folkRef.current,
            dt,
            envRef.current.time,
            others,
            randRef.current,
            dialogRef.current?.folk ?? null,
            evRes.heldFolk,
            nearFolk,
          );
        }
      }

      const { time, season } = envRef.current;
      if (season === "winter" && !reduced) stepSnow(snow, dt, snowW, snowH, clock);

      const viewW = canvas.width / scale;
      const viewH = canvas.height / scale;
      const p = { x: freeRef.current.x, y: freeRef.current.y };
      // In a fight the camera may pass the map's bottom edge by what the pad covers: what shows
      // there lies behind the buttons, and no fighter does (audit B2, 2026-12-24).
      const padWorld = padCameraBias(padCoverRef.current, dpr, scale) * 2;
      // (Held sideways the buttons sit in the corners and the middle stays free.)
      const fightExtra = questActive(questRef.current) && viewH > viewW ? padWorld : 0;
      const pierGoal = !questActive(questRef.current) && padCoverRef.current > 0 && viewH > viewW ? pierCameraLift(Math.round(p.x), Math.round(p.y)) : 0;
      const extraStep = reduced ? Infinity : dt * 160;
      camExtraRef.current += Math.min(extraStep, Math.max(-extraStep, fightExtra - camExtraRef.current));
      // Eased apart from the fight's room, so the end of a fight never moves the view at once.
      pierLiftRef.current += Math.min(extraStep, Math.max(-extraStep, pierGoal - pierLiftRef.current));
      const cam = cameraFor(
        p.x * TOWN_TILE + TOWN_TILE / 2,
        // On touch screens the pad covers the bottom; centre the player in what is left.
        p.y * TOWN_TILE + TOWN_TILE / 2 + padCameraBias(padCoverRef.current, dpr, scale) + pierLiftRef.current,
        viewW,
        viewH,
        TOWN_COLS * TOWN_TILE,
        TOWN_ROWS * TOWN_TILE + Math.max(camExtraRef.current, pierLiftRef.current),
      );
      lastView = { x: cam.x, y: cam.y, w: viewW, h: viewH };
      viewRef.current = { cam: { x: cam.x, y: cam.y }, scale, dpr };

      const hiddenNow = canvasHiddenRef.current;
      if (hiddenNow && wasCanvasHidden && now - lastDrawAt < 500) {
        if (diag) {
          canvas.dataset.diag = fightDiag(questRef.current, questClockRef.current, freeRef.current, heartsRef.current, worldRef.current);
        }
        return;
      }
      wasCanvasHidden = hiddenNow;
      lastDrawAt = now;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#1a2a1a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const currentArt = artRef.current;
      if (!currentArt) return;
      if (!ground || ground.season !== season || ground.art !== currentArt) {
        ground = { season, art: currentArt, canvas: prerenderGround(currentArt, season) };
      }
      const qw = worldRef.current;
      const sceneT = now / 1000;
      // Camera shake (none with reduced motion: fx.addShake never starts one then).
      const sh = questActive(questRef.current) ? shakeOffset(fxRef.current, sceneT) : { x: 0, y: 0 };
      const shakeX = Math.round(sh.x * scale);
      const shakeY = Math.round(sh.y * scale);
      ctx.setTransform(scale, 0, 0, scale, -cam.x * scale + shakeX, -cam.y * scale + shakeY);

      const actors: SpriteActor[] = [];
      const shots: Shot[] = [];
      dustRef.current.puffs = dustRef.current.puffs.filter((d) => now - d.born < DUST_MS);
      for (const d of dustRef.current.puffs) {
        shots.push({
          kind: "dust",
          x: d.x * TOWN_TILE + TOWN_TILE / 2,
          y: d.y * TOWN_TILE + TOWN_TILE - 3,
          dir: "down",
          age: (now - d.born) / DUST_MS,
        });
      }
      const jw = jaiRef.current.walker;
      const jp = walkerPosition(jw);
      const questOn = questActive(questRef.current);
      const liveEvent = playingRef.current && !questOn ? (eventsRef.current?.now ?? null) : null;
      const activeBubbles = liveEvent?.kind === "chat" ? chatBubbles(liveEvent) : null;
      const jr = questOn ? jaiQuestRef.current.reaction : null;
      const jPose = jr ? jaiReactionPose(jr.kind, sceneT - jr.at, reduced) : { lift: 0, dx: 0 };
      // Owner, 2026-12-26: Jai's name tag shows when close; his spoken reactions always show.
      const jaiNotice = now < ouchUntilRef.current ? JAI_OUCH : now < jaiTagRef.current.until ? jaiTagRef.current.text : null;
      const jaiTag = jaiNotice ?? (nameTagShown(p, jp) ? JAI_NAME_TAG : undefined);
      actors.push({
        x: jp.x * TOWN_TILE,
        y: jp.y * TOWN_TILE,
        facing: jw.facing,
        moving: Boolean(jw.target),
        walkClock: jw.walkClock,
        lift: jPose.lift,
        dx: jPose.dx,
        sprite: JAI_SPRITE,
        ...(jaiTag ? { tag: jaiTag, tagStyle: jaiNotice ? "notice" : "name" } : {}),
      });
      for (const c of catsRef.current) {
        const cw = c.wander.walker;
        const cp = walkerPosition(cw);
        actors.push({
          x: cp.x * TOWN_TILE,
          y: cp.y * TOWN_TILE,
          facing: cw.facing,
          moving: Boolean(cw.target),
          walkClock: cw.target ? cw.walkClock : clock,
          sprite: { kind: "cat", coat: TOWN_CATS[catsRef.current.indexOf(c)].coat },
          ...(c.scaredUntil !== undefined && now < c.scaredUntil ? { tag: "!", tagStyle: "notice" as const } : {}),
        });
      }
      if (!questOn) {
        for (let i = 0; i < folkRef.current.length; i += 1) {
          const fw = folkRef.current[i].walker;
          const fp = walkerPosition(fw);
          const hasBubble =
            activeBubbles !== null &&
            ((FOLK[i].id === "note" && activeBubbles.note) || (FOLK[i].id === "saeng" && activeBubbles.saeng));
          // Owner, 2026-12-26: townsfolk name tags show only when the hero walks close.
          const showName = !hasBubble && nameTagShown(p, fp);
          actors.push({
            x: fp.x * TOWN_TILE,
            y: fp.y * TOWN_TILE,
            facing: fw.facing,
            moving: Boolean(fw.target),
            walkClock: fw.walkClock,
            sprite: folkSprite(i),
            ...(showName ? { tag: FOLK[i].name, tagStyle: "name" as const } : {}),
          });
        }
      }
      // The charge move: sword wave, fireball area, three arrows, cat stampede (BH-2, W-31).
      const ch = chargeRef.current;
      if (ch) {
        const t = questClockRef.current - ch.start;
        const endAt = ch.move.kind === "stampede" ? STAMPEDE_SECONDS : 0.8;
        if (t > endAt) chargeRef.current = null;
        else if (ch.move.kind === "stampede") {
          const v = DIR8_VEC[ch.facing];
          const side = { x: -v.y, y: v.x };
          const reaches = [-1, 0, 1].map((off) => ch.move.lanes.find((l) => l.offset === off)?.reach ?? 0);
          for (const sc of stampedeAt(t, reaches, reduced)) {
            actors.push({
              x: (ch.from.x + side.x * sc.lane + v.x * sc.along) * TOWN_TILE,
              y: (ch.from.y + side.y * sc.lane + v.y * sc.along) * TOWN_TILE,
              facing: ch.facing,
              moving: !reduced,
              walkClock: clock,
              alpha: sc.alpha,
              sprite: { kind: "cat", coat: sc.coat },
            });
          }
        } else if (ch.move.kind === "volley") {
          const v = DIR8_VEC[ch.facing];
          const side = { x: -v.y, y: v.x };
          const speed = ATTACKS.archer.speed;
          for (const lane of ch.move.lanes) {
            const d = 0.5 + (t - 0.2) * speed;
            if (t < 0.2 || d > lane.reach + 0.5) continue;
            shots.push({
              kind: "arrow",
              x: (ch.from.x + side.x * lane.offset + 0.5 + v.x * d) * TOWN_TILE,
              y: (ch.from.y + side.y * lane.offset + 0.5 + v.y * d) * TOWN_TILE - 3,
              dir: ch.facing,
            });
          }
        } else if (ch.move.kind === "blast") {
          ch.move.tiles.forEach((tile) => {
            const from = 0.3;
            if (t >= from && t < from + 0.25) {
              shots.push({ kind: "blast", x: (tile.x + 0.5) * TOWN_TILE, y: (tile.y + 0.5) * TOWN_TILE, dir: ch.facing });
            }
          });
        }
      }
      // A door: where the hero is in the walk in or out.
      const door = doorRef.current;
      let doorState: ReturnType<typeof doorEntry> | null = null;
      let doorSeconds = 0;
      if (door) {
        door.start ??= now;
        doorSeconds = (now - door.start) / 1000;
        if (door.kind === "out") doorState = doorExit(doorSeconds);
        else doorState = doorEntry(door.skip ? doorSeconds + DOOR_OPEN_SECONDS + DOOR_WALK_SECONDS : doorSeconds);
      }
      const stepping = door && !door.skip ? doorState : null;
      let heroDrawX = p.x;
      let heroDrawY = p.y;
      if (stepping && door) {
        heroDrawX += (door.building.doorX - p.x) * stepping.walk;
        const raise = LEVEL_DOOR_BUILDINGS.has(door.building.id) ? DOOR_RAISE : STEP_DOOR_RAISE;
        heroDrawY += (doorApproach(door.building).y - p.y - raise) * stepping.walk;
      }
      if (playingRef.current) {
        const fh = freeRef.current;
        const atkNow = attackRef.current;
        const atkT = atkNow ? (now - atkNow.start) / 1000 : 0;
        // A dash out of a swing shows the dash; the blow itself still lands where it was aimed.
        const poseDur = atkNow ? (atkNow.cls === "cat" && atkNow.act === "shake" ? SHAKE_SECONDS : ATTACKS[atkNow.cls].pose) : 0;
        const pose =
          atkNow && !dashRef.current && atkT < poseDur
            ? atkNow.cls === "cat" && atkNow.act !== undefined
              ? catPoseCol(atkT, atkNow.act)
              : attackPoseCol(atkNow.cls, atkT)
            : undefined;
        if (atkNow && !atkNow.noShot) {
          // The arrow or fireball in flight, then the fireball's burst.
          const dv = DIR8_VEC[atkNow.facing];
          const v = [dv.x, dv.y];
          const cx = atkNow.from.x * TOWN_TILE + TOWN_TILE / 2;
          const cy = atkNow.from.y * TOWN_TILE + TOWN_TILE / 2 - 3;
          const d = projectileDistance(atkNow.cls, atkT, atkNow.tiles);
          const kind = ATTACKS[atkNow.cls].projectile;
          if (kind && d !== null) shots.push({ kind, x: cx + v[0] * d * TOWN_TILE, y: cy + v[1] * d * TOWN_TILE, dir: atkNow.facing });
          else if (kind === "fireball" && atkNow.landed) {
            const end = Math.max(atkNow.tiles, 0.5);
            shots.push({ kind: "burst", x: cx + v[0] * end * TOWN_TILE, y: cy + v[1] * end * TOWN_TILE, dir: atkNow.facing });
          }
        }
        // "เดินอัตโนมัติ" blinks over the hero while the guide walks them
        // (steady with reduced motion).
        const blinkOn = reduced || Math.floor(now / 450) % 2 === 0;
        // "กด A ..." over the hero, only while A would really open or read it.
        const canAct =
          !dialogRef.current &&
          !menuOpenRef.current &&
          !guideOpenRef.current &&
          !heroMenuOpenRef.current &&
          !pausedRef.current &&
          !autoRef.current &&
          !doorRef.current &&
          !questActive(questRef.current);
        const actTarget = canAct ? interactionNow() : null;
        const words = canAct ? actionPrompt(actTarget) : null;
        // Owner, 2026-12-26: "กด A ..." moved out of the hero's head into a single DOM bar.
        const prompt = words && promptFor(words, playsByTouch());
        if (prompt !== promptTextRef.current) {
          promptTextRef.current = prompt ?? null;
          const el = promptBarRef.current;
          if (el) {
            el.textContent = prompt ?? "";
            el.hidden = !prompt;
          }
        }
        // Dash afterimages: fading copies washed in the hero's class colour.
        const heroCls = HERO_CHOICES[heroRef.current];
        const heroDrawSprite = heroSprite(currentArt, heroRef.current, lanternQuestRef.current.outfit);
        if (questOn) {
          for (const g of fxRef.current.ghosts) {
            const k = (sceneT - g.born) / GHOST_SECONDS;
            if (k < 0 || k >= 1) continue;
            actors.push({
              x: g.x,
              y: g.y,
              facing: g.facing,
              moving: true,
              walkClock: g.walkClock,
              sprite: heroDrawSprite,
              alpha: 0.5 * (1 - k),
              flash: 0.85,
              flashColor: CLASS_FX[heroCls.attack].hi,
            });
          }
        }
        const sq = heroSquashRef.current;
        const sqv = questOn ? squash(sq.kind, sceneT - sq.at, reduced, sq.axis) : { sx: 1, sy: 1 };
        // A white flash for a moment when hurt, then a slow blink while safe (≤ 3 a second; none with reduced motion).
        const sinceHurt = sceneT - heroHurtAtRef.current;
        const heroFlash = questOn && sinceHurt < 0.12 ? 1 : 0;
        const invulnBlink = questOn && !reduced && sinceHurt < heroBlinkSecondsRef.current && Math.floor(sinceHurt * 6) % 2 === 1;
        actors.push({
          x: heroDrawX * TOWN_TILE + (questOn ? heroRecoilSignRef.current * heroRecoil(sinceHurt, reduced) : 0),
          y: heroDrawY * TOWN_TILE,
          // In a doorway the hero can stand above the building's base; keep them in front of it and the open door.
          base:
            stepping && door
              ? Math.max((heroDrawY + 1) * TOWN_TILE, (door.building.y + door.building.h) * TOWN_TILE + 1)
              : undefined,
          sx: sqv.sx,
          sy: sqv.sy,
          rot: questOn ? rollAngle(sceneT - rollAtRef.current, reduced) : 0,
          flash: heroFlash,
          alpha: stepping ? stepping.alpha : invulnBlink ? 0.45 : 1,
          facing: stepping ? (door?.kind === "in" ? "up" : "down") : atkNow && pose !== undefined ? atkNow.facing : fh.facing,
          moving: stepping ? stepping.walk > 0 && stepping.walk < 1 : pose === undefined && Math.hypot(fh.vx, fh.vy) > 0.05,
          walkClock: stepping ? doorSeconds : fh.walkClock,
          poseCol: pose,
          sprite: heroDrawSprite,
          tag: autoRef.current && !autoRef.current.byTap ? (blinkOn ? AUTO_WALK_TAG : undefined) : undefined,
          tagStyle: "notice",
        });
      } else if (promptTextRef.current !== null) {
        promptTextRef.current = null;
        const el = promptBarRef.current;
        if (el) {
          el.textContent = "";
          el.hidden = true;
        }
      }
      // Bug Hunt layers: enemies sorted with the town, effects under and over everyone.
      const qClock = questClockRef.current;
      const heroAt = { x: freeRef.current.x, y: freeRef.current.y };
      const fxNow = fxRef.current;
      const heldB = bHeldRef.current;
      const fighting = questFighting(questRef.current);
      const heroColor = CLASS_FX[HERO_CHOICES[heroRef.current].attack];
      const enemyExtras = questOn && qw ? enemyDrawables(ctx, qw, qClock, clock, heroAt, reduced) : undefined;
      // The beaten boss's remains sort with the town like any other actor.
      const remains = questOn ? fxNow.bossDeath : null;
      let extras = remains
        ? [
            ...(enemyExtras ?? []),
            {
              base: bossRemainsBase(remains),
              x0: remains.x - 24,
              y0: remains.y - 24,
              x1: remains.x + 24,
              y1: remains.y + 12,
              draw: () => drawBossRemains(ctx, remains, sceneT, reduced),
            },
          ]
        : enemyExtras;
      if (stepping && door) {
        // Just above the building's own base: over the sprite, under the hero.
        const b = door.building;
        const base = (b.y + b.h) * TOWN_TILE;
        const x = b.x * TOWN_TILE + b.spriteOffsetX;
        const y = base - currentArt.img[b.sprite].height;
        const night = tintFor(time).lightsOn;
        extras = [
          ...(extras ?? []),
          { base: base + 0.5, x0: x, y0: y, x1: x + b.w * TOWN_TILE, y1: base, draw: () => drawOpenDoor(ctx, b.id, x, y, stepping.open, night) },
        ];
      }
      const tapWalk = autoRef.current;
      if (tapWalk?.byTap && tapWalk.path.length > 0) {
        const markerTile = tapWalk.path[tapWalk.path.length - 1];
        extras = [
          ...(extras ?? []),
          {
            base: 0,
            x0: markerTile.x * TOWN_TILE,
            y0: markerTile.y * TOWN_TILE,
            x1: (markerTile.x + 1) * TOWN_TILE,
            y1: (markerTile.y + 1) * TOWN_TILE,
            draw: () => drawTapMarker(ctx, markerTile, clock, reduced),
          },
        ];
      }
      // Hand-held festival lantern when wearing the outfit in town (not in Bug Hunt, doors, or attacks).
      const handLantern =
        playingRef.current &&
        lanternQuestRef.current.outfit &&
        !questOn &&
        !stepping &&
        !attackRef.current
          ? handLanternAt(
              heroDrawX * TOWN_TILE,
              heroDrawY * TOWN_TILE,
              freeRef.current.facing,
              reduced || Math.hypot(freeRef.current.vx, freeRef.current.vy) <= 0.05
                ? 0
                : Math.floor(freeRef.current.walkClock * 4) % 2,
            )
          : null;
      if (handLantern) {
        const heroBase = (heroDrawY + 1) * TOWN_TILE;
        extras = [
          ...(extras ?? []),
          {
            base: handLantern.behind ? heroBase - 0.5 : heroBase + 0.5,
            x0: handLantern.x,
            y0: handLantern.y - 1,
            x1: handLantern.x + 6,
            y1: handLantern.y + 6,
            draw: () => drawHandLantern(ctx, handLantern.x, handLantern.y),
          },
        ];
      }
      const luresNow = activeLures(lanternQuestRef.current);
      if (!questOn && playingRef.current) {
        const qNow = lanternQuestRef.current;
        runawaysRef.current ??= newRunaways(randRef.current);
        thiefRef.current ??= newThief(qNow);
        const activeFlowers =
          qNow.accepted.includes("flowers") && !qNow.done.includes("flowers")
            ? FLOWER_SPOTS.filter((s) => !qNow.flowers.includes(s))
            : [];
        const qx = questExtras(ctx, {
          runaways: runawaysRef.current,
          activeFlowers,
          thief: thiefRef.current,
          peek: peekLevel(qNow),
          lures: { flower: luresNow.flower, bobber: luresNow.bobber },
          clock,
          reduced,
        });
        if (qx.length > 0) extras = [...(extras ?? []), ...qx];
      }
      const activeTrail = !questOn ? pawTrail(lanternQuestRef.current) : [];
      const trail = activeTrail.length > 0 ? activeTrail : !questOn ? lurePaws(lanternQuestRef.current) : [];
      const underlay = questOn
        ? () => {
            drawFxGround(ctx, fxNow, sceneT);
            if (qw) drawQuestUnderlay(ctx, qw, qClock, heroAt, reduced);
            if (heldB !== null && heldB > 0.25 && fighting) {
              drawChargeAura(ctx, p.x * TOWN_TILE + TOWN_TILE / 2, p.y * TOWN_TILE + TOWN_TILE - 3, chargeRatioAs(HERO_CHOICES[heroRef.current].attack, heldB), heroColor, sceneT, reduced);
            }
          }
        : trail.length > 0 || liveEvent?.kind === "birds"
          ? () => {
              if (trail.length > 0) drawPaws(ctx, trail);
              if (liveEvent?.kind === "birds") drawBirdShadows(ctx, liveEvent);
            }
          : undefined;
      const baseOverlay = questOn
        ? () => {
            const atkNow = attackRef.current;
            if (atkNow && atkNow.cls === "warrior" && playingRef.current) {
              const t = (now - atkNow.start) / 1000;
              // Owner 2026-12-19: a real sword swing, drawn around the hero's real position along the aim.
              drawSlash(
                ctx,
                atkNow.at.x * TOWN_TILE + TOWN_TILE / 2,
                atkNow.at.y * TOWN_TILE + TOWN_TILE / 2 - 2,
                Math.atan2(atkNow.aim.y, atkNow.aim.x),
                t,
                ATTACKS.warrior.pose,
                reducedRef.current,
              );
            }
            const chg = chargeRef.current;
            if (chg) {
              const t = qClock - chg.start;
              const v = DIR8_VEC[chg.facing];
              if (chg.move.kind === "wave" && t >= 0.15) {
                const d = Math.min(chg.move.tiles.length + 0.5, (t - 0.15) * 14);
                if (t < 0.6) {
                  const x0 = (chg.from.x + 0.5) * TOWN_TILE;
                  const y0 = (chg.from.y + 0.5) * TOWN_TILE - 2;
                  drawWaveTrail(ctx, x0, y0, chg.facing, d, CLASS_FX.warrior, TOWN_TILE);
                }
              } else if (chg.move.kind === "volley" && t >= 0.2) {
                const side = { x: -v.y, y: v.x };
                for (const lane of chg.move.lanes) {
                  const d = 0.5 + (t - 0.2) * ATTACKS.archer.speed;
                  if (d > lane.reach + 0.5) continue;
                  drawArrowTrail(
                    ctx,
                    (chg.from.x + side.x * lane.offset + 0.5 + v.x * d) * TOWN_TILE,
                    (chg.from.y + side.y * lane.offset + 0.5 + v.y * d) * TOWN_TILE - 3,
                    chg.facing,
                    14,
                    CLASS_FX.archer.hi,
                  );
                }
              }
            }
            drawFxAir(ctx, fxNow, sceneT);
            const cup = coffeeRef.current;
            if (cup?.phase === "fly" && cup.from) {
              const k = Math.min(1, Math.max(0, (sceneT - cup.start) / COFFEE_FLY_SECONDS));
              const lift = reduced ? 0 : Math.sin(k * Math.PI) * 6;
              const x0 = (cup.from.x + 0.5) * TOWN_TILE;
              const y0 = cup.from.y * TOWN_TILE + 4;
              const x1 = (heroAt.x + 0.5) * TOWN_TILE;
              const y1 = heroAt.y * TOWN_TILE + 4;
              drawCoffeeCup(ctx, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - lift);
            }
            if (qw) {
              drawQuestOverlay(ctx, qw, qClock, reduced, labelFontRef.current);
              const jr2 = jaiQuestRef.current.reaction;
              if (jr2?.kind === "point" && qw.boss) {
                drawPointArrow(ctx, jp.x * TOWN_TILE + 12, jp.y * TOWN_TILE + 4, qw.boss.x * TOWN_TILE + 8, qw.boss.y * TOWN_TILE + 8);
              }
              drawEdgeArrows(ctx, qw, { x: cam.x, y: cam.y, w: viewW, h: viewH - (viewH > viewW ? padWorld : 0) });
            }
          }
        : liveEvent
          ? () => {
              if (liveEvent.kind === "birds") {
                drawBirds(ctx, liveEvent, tintFor(time).lightsOn);
              } else if (liveEvent.kind === "butterfly") {
                drawButterfly(ctx, liveEvent);
              } else if (liveEvent.kind === "chat" && activeBubbles) {
                if (activeBubbles.saeng && folkRef.current[liveEvent.saengIndex]) {
                  const sp = walkerPosition(folkRef.current[liveEvent.saengIndex].walker);
                  drawBubble(ctx, sp.x * TOWN_TILE, sp.y * TOWN_TILE, "lantern", liveEvent.t % 4);
                }
                if (activeBubbles.note && folkRef.current[liveEvent.noteIndex]) {
                  const np = walkerPosition(folkRef.current[liveEvent.noteIndex].walker);
                  drawBubble(ctx, np.x * TOWN_TILE, np.y * TOWN_TILE, "note", liveEvent.t - 2);
                }
              }
            }
          : undefined;
      const overlay =
        baseOverlay || handLantern
          ? () => {
              baseOverlay?.();
              if (handLantern) {
                lanternGlow(
                  ctx,
                  handLantern.x + 3,
                  handLantern.y + 3,
                  34,
                  tintFor(time).lightsOn ? 0.5 : 0.18,
                );
              }
            }
          : undefined;
      const box = (e: { x: number; y: number }, grow: number) => ({
        x0: e.x * TOWN_TILE - grow,
        y0: e.y * TOWN_TILE - grow,
        x1: e.x * TOWN_TILE + TOWN_TILE + grow,
        y1: e.y * TOWN_TILE + TOWN_TILE,
        base: e.y * TOWN_TILE + TOWN_TILE,
      });
      drawTownScene(ctx, {
        extras,
        reveal: questOn && qw ? [box(heroAt, 0), ...qw.bugs.map((b) => box(b, 0)), ...(qw.boss ? [box(qw.boss, 4)] : [])] : undefined,
        underlay,
        overlay,
        art: currentArt,
        ground: ground.canvas,
        season,
        tint: tintFor(time),
        clock,
        reduced,
        actors,
        shots,
        snow,
        stamps: stampBookRef.current.earned,
        tank: keepRef.current.tank,
        lit: lanternQuestRef.current.lit,
        questOpen: questRef.current === "town",
        view: { x: cam.x, y: cam.y, w: viewW, h: viewH },
        labelFont: labelFontRef.current,
        labelUnit,
      });
      // Past the map's bottom edge the forest goes on: its last rows again, behind the touch pad.
      const mapH = TOWN_ROWS * TOWN_TILE;
      if (cam.y + viewH > mapH) {
        if (!forest || forest.season !== season || forest.time !== time || forest.art !== currentArt) {
          forest = { season, time, art: currentArt, canvas: forestStrip(currentArt, ground.canvas, season, time) };
        }
        for (let y = mapH; y < cam.y + viewH; y += forest.canvas.height) ctx.drawImage(forest.canvas, 0, y);
      }
      // Charge gauge over the hero while B is held (steady, no flashing).
      const held = bHeldRef.current;
      if (held !== null && held > 0.25 && questFighting(questRef.current)) {
        const r = chargeRatioAs(HERO_CHOICES[heroRef.current].attack, held);
        const gx = Math.round(p.x * TOWN_TILE);
        const gy = Math.round(p.y * TOWN_TILE) - 10;
        ctx.fillStyle = "#292d32";
        ctx.fillRect(gx - 1, gy - 1, 18, 5);
        ctx.fillStyle = r >= 1 ? "#f4ebd8" : "#d99b59";
        ctx.fillRect(gx, gy, Math.round(16 * r), 3);
      }
      // The door's iris goes over everything, centred on the hero as drawn.
      if (door && doorState) {
        if (doorState.iris !== null) {
          drawIris(
            ctx,
            { x: cam.x, y: cam.y, w: viewW, h: viewH },
            heroDrawX * TOWN_TILE + TOWN_TILE / 2,
            heroDrawY * TOWN_TILE + TOWN_TILE / 2,
            irisRadius(doorState.iris, door.kind === "in", Math.hypot(viewW, viewH)),
          );
        }
        if (doorState.done) {
          if (door.kind === "out") doorRef.current = null;
          else if (!door.handed) {
            // The screen stays black until the page switches to the room.
            door.handed = true;
            enterBuilding(currentArt, door.building);
          }
        }
      }
      if (diag) {
        drawDiag();
        canvas.dataset.diag = fightDiag(questRef.current, questClockRef.current, freeRef.current, heartsRef.current, worldRef.current);
      }
    };

    const onVisibility = () => {
      // The festival and lantern night draw the town themselves.
      if (document.hidden || !activeRef.current || feastRef.current === "festival" || feastRef.current === "lantern") {
        cancelAnimationFrame(raf);
        raf = 0;
        heldRef.current = [];
        if (document.hidden) pauseQuest();
      } else if (!raf) {
        last = performance.now();
        skipGap = true;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    loopSyncRef.current = onVisibility;
    if (activeRef.current) {
      raf = requestAnimationFrame(() => {
        if (!activeRef.current || document.hidden || feastRef.current === "festival" || feastRef.current === "lantern") {
          raf = 0;
          return;
        }
        last = performance.now();
        skipGap = true;
        raf = requestAnimationFrame(frame);
      });
    }
    return () => {
      loopSyncRef.current = () => undefined;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("contextlost", onContextLost);
      document.removeEventListener("visibilitychange", onHidden);
      // The listener goes first: releasing the probe must not count as a loss.
      gpuProbe?.canvas.removeEventListener("webglcontextlost", onGpuLost);
      gpuProbe?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [changeLanternQuest, saveTown, setHero, heroInput, enterBuilding, lanternQuestRef, openInteraction, pauseQuest, interactionNow, planWalk, showToast, strayCats, walkTo]);

  // ----------------------------------------------------------- touch pad
  // The floating stick walks the hero at any angle through `stickRef` (Owner
  // 2026-12-18); its nearest of 4 directions only moves the dialog's choice
  // cursor and stops the guide's auto-walk, through the same press/release
  // as the keyboard.
  const onStick = useCallback((v: { x: number; y: number } | null) => {
    stickRef.current = v;
  }, []);
  const onStickDir = useCallback(
    (dir: Dir | null) => {
      const prev = stickDirRef.current;
      if (prev === dir) return;
      if (prev) releaseDir(prev);
      stickDirRef.current = dir;
      if (!dir) return;
      if (dialogRef.current) pressDir(dir);
      else autoRef.current = null;
    },
    [pressDir, releaseDir],
  );

  const onBCancel = useCallback(() => {
    bHeldRef.current = null;
  }, []);

  /** Cooldown and charge read-outs for the touch attack, dash and dodge buttons (1 = ready). */
  const getCombatStatus = useCallback((): CombatStatus => {
    const cls = HERO_CHOICES[heroRef.current].attack;
    const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
    const lastAttack = lastAttackRef.current;
    const lastDash = lastDashRef.current;
    const lastDodge = lastDodgeRef.current;
    const held = bHeldRef.current;
    const wait = cls === "cat" && catBeatRef.current ? BEAT_COOLDOWN[catBeatRef.current.beat] : CLASS_STATS[cls].cooldown;
    return {
      attack: lastAttack === null ? 1 : clamp01((performance.now() - lastAttack) / 1000 / wait),
      dash: lastDash === null ? 1 : clamp01((questClockRef.current - lastDash) / DASH_COOLDOWN),
      dodge: lastDodge === null ? 1 : clamp01((questClockRef.current - lastDodge) / DODGE_COOLDOWN),
      charge: held !== null && held > 0.25 ? chargeRatioAs(cls, held) : 0,
    };
  }, []);

  const fastwork = resolveFastworkCta(process.env.NEXT_PUBLIC_FASTWORK_URL);
  const typing = dialog ? typedDialog !== dialog : false;

  /**
   * The RPG text box. Jai's welcome adds a page count, a ✕ (skip / close,
   * always there) and tap-to-read-on on the text; on the hero select it sits
   * under the picker, at the bottom of the screen.
   */
  const welcomeNext = dialog?.welcome ? dialog.choices.find((c) => c.id === "next" || c.id === "done") : undefined;
  const dialogBox = dialog && (
    <div
      ref={dialogBoxRef}
      className={`${styles.dialog} ${dialog.welcome === "picker" ? styles.dialogInSelect : ""}`}
      role="dialog"
      aria-modal="false"
      aria-label={dialog.speaker}
      onClick={(e) => {
        if (!typing) return;
        if (e.target instanceof Element && e.target.closest("button")) return;
        setShownLength(dialog.text.length, dialog);
      }}
    >
      {dialog.item === "rod" && <RodItemCard label={questCopy.rod.got} />}
      {dialog.isJai && (
        <div className={styles.portrait} aria-hidden="true">
          <JaiPortrait art={art} />
        </div>
      )}
      <div className={styles.dialogBody}>
        <div className={styles.speakerRow}>
          <p className={styles.speaker}>{dialog.speaker}</p>
          {dialog.welcome === "picker" && (
            <span className={styles.pageNo}>
              {(dialog.page ?? 0) + 1}/{jaiWelcome.picker.length}
            </span>
          )}
          {dialog.welcome && (
            <button type="button" className={styles.dialogClose} onClick={closeDialog} aria-label="ปิดกล่องข้อความจ๋าย">
              <PixelIcon name="close" />
            </button>
          )}
        </div>
        <TownDialogText
          text={dialog.text}
          store={shownStore}
          className={styles.text}
          caretClassName={styles.caret}
          onClick={
            dialog.welcome || dialog.coffee
              ? () => {
                  // Tap the text: show it all, then read on.
                  if (shownRef.current < dialog.text.length) {
                    setShownLength(dialog.text.length, dialog);
                  } else if (welcomeNext) runChoice(welcomeNext);
                  else if (dialog.coffee) closeDialog();
                }
              : undefined
          }
        />
        {/* Jai's welcome keeps its buttons on screen while the text types,
            so keyboard focus never drops; "ถัดไป" then shows the whole page
            first. Other text boxes show their choices once typed. */}
        {(!typing || dialog.welcome) && (
          <div className={styles.choices}>
            {dialog.choices.map((c, i) => (
              <button
                key={c.label}
                type="button"
                className={`${styles.choice} ${i === choiceIndex ? styles.choiceActive : ""}`}
                onClick={() => {
                  if (typing && (c.id === "next" || c.id === "done")) {
                    setShownLength(dialog.text.length, dialog);
                  } else runChoice(c);
                }}
                onMouseEnter={() => setChoiceIndex(i)}
              >
                {i === choiceIndex ? "▶ " : ""}
                {c.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={styles.root} inert={inside !== null || paused} onContextMenu={(e) => e.preventDefault()}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        tabIndex={0}
        role="img"
        aria-label="เมืองพิกเซลของ Tiny Bit Web Studio ใช้ลูกศรหรือ WASD เดิน กด Enter หรือ Z เพื่อคุยและเปิดประตูอาคาร"
        onPointerDown={onCanvasPointerDown}
        onPointerUp={onCanvasPointerUp}
        onPointerCancel={onCanvasPointerCancel}
      />

      {/* Letterbox bars of Jai's coffee cutscene (Owner, 2026-12-19); under the quest bar, the text box and the pad. */}
      <div className={styles.cutscene} data-on={cutsceneOn} aria-hidden="true">
        <div className={`${styles.cutsceneBar} ${styles.cutsceneTop}`} />
        <div className={`${styles.cutsceneBar} ${styles.cutsceneBottom}`} />
      </div>

      {/* Above the hero select while it shows, so "อ่านแบบรายการ" works from
          the first screen (Owner, 2026-12-17: "ทำให้ปุ่มอ่านแบบรายการใช้ได้ตั้งแต่แรก").
          Single top row with เมนู on the right (Owner, 2026-12-26). */}
      <div className={`${styles.hud} ${playing ? "" : styles.hudOverSelect}`}>
        <span className={styles.badge}>Tiny Bit<span className={styles.badgeRest}> Web Studio</span></span>
        <span className={styles.hudTime}>
          {TIME_LABEL[env.time]} · {SEASON_LABEL[env.season]}
          {env.forced ? " (ทดสอบ)" : ""}
        </span>
        {onShowList && !hudCovered && (
          <div className={styles.hudActions}>
            <button type="button" className={styles.homeLink} onClick={onShowList}>
              ดูพอร์ตแบบอ่านไว (HR)
            </button>
            <a
              className={`${styles.homeLink} ${styles.cvLink}`}
              href={techCv.src}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (e.detail > 0) focusGame();
              }}
            >
              Tech CV (PDF) <span aria-hidden="true">↗</span>
            </a>
          </div>
        )}
      </div>

      {playing && questActive(questPhase) && (
        <LazyBoundary onFail={endQuest}>
          <QuestBar
            hearts={heartsLeft}
            heartsMax={HEARTS_MAX}
            heartsLabel={`พลังชีวิต ${heartsLeft} จาก ${HEARTS_MAX}`}
            shields={HERO_CHOICES[heroIndex].attack === "warrior" ? shieldsLeft : null}
            shieldsMax={SHIELD_MAX}
            shieldsLabel={`โล่ ${shieldsLeft} จาก ${SHIELD_MAX}`}
            card={questPhase === "defeat" ? "defeat" : questPaused ? "pause" : null}
            tip={DEFEAT_TIPS[defeatInfo.cause]}
            bossLeft={defeatInfo.bossLeft}
            won={questPhase === "victory" && !badgeOpen}
            slow={questSlow}
            onToggleSlow={toggleQuestSlow}
            onResume={resumeQuest}
            notice={questNotice}
            drill={
              drillOn &&
              questPhase === "wave1" && (
                <LazyBoundary onFail={endDrill}>
                  <QuestDrill
                    paused={questPaused}
                    portrait={<JaiPortrait art={art} />}
                    getState={() => {
                      const touch = playsByTouch();
                      const { facing } = freeRef.current;
                      const walled = stepAheadBlocked(freeRef.current, facing, makeBlocked(occupiedTiles(jaiRef.current.walker)));
                      const now = drillRef.current;
                      if (touch !== now.touch || walled !== now.walled) drillRef.current = { ...now, touch, walled };
                      return drillRef.current;
                    }}
                    onPoint={(target) => {
                      // Words for the keyboard need no arrow at a button.
                      setDrillPoint(drillRef.current.touch ? target : null);
                      drillRef.current = { ...drillRef.current, early: false };
                    }}
                    onDone={endDrill}
                  />
                </LazyBoundary>
              )
            }
            soundOn={soundOn}
            onToggleSound={toggleSound}
            onExit={endQuest}
            onRetry={retryQuest}
          />
        </LazyBoundary>
      )}

      <ModalShell isOpen={badgeOpen} titleId="bh-badge-title" kicker={BADGE.kicker} title={BADGE.title} closeLabel={BADGE.close} onClose={closeBadge}>
        <div className={styles.bhBadge} role="img" aria-label={FIGHT_TEXT.starsLabel(starCount(stars))}>
          <span className={styles.bhBadgeStar}>{starRow(starCount(stars))}</span>
        </div>
        <ul className={styles.bhStars}>
          <li>
            <span>★</span> {FIGHT_TEXT.starWon}
          </li>
          <li>
            <span>{stars.fast ? "★" : "☆"}</span> {FIGHT_TEXT.starFast(FAST_SECONDS, wonRun.seconds)}
          </li>
          <li>
            <span>{stars.clean ? "★" : "☆"}</span> {FIGHT_TEXT.starClean(wonRun.hits)}
          </li>
        </ul>
        <p className={styles.bhRecordsTitle}>{FIGHT_TEXT.records}</p>
        <ul className={styles.bhRecords}>
          {HERO_CHOICES.filter((_, i) => heroOpen(i, lanternQuest.lit)).map((h) => {
            const r = records[h.attack];
            return (
              <li key={h.id}>
                <strong>{h.nameTh}</strong>
                <span>{r ? `${r.seconds} ${FIGHT_TEXT.seconds}` : FIGHT_TEXT.noRecord}</span>
                {r && <span aria-label={FIGHT_TEXT.starsLabel(r.stars)}>{starRow(r.stars)}</span>}
              </li>
            );
          })}
        </ul>
        <p>{BADGE.note}</p>
        <p>{BADGE.jai}</p>
        <div className={styles.bhBadgeActions}>
          <button type="button" className="button button-primary" onClick={badgeToContact}>
            {BADGE.cta}
          </button>
          <button type="button" className="button button-secondary" onClick={retryQuest}>
            {FIGHT_TEXT.rematch}
          </button>
          <button type="button" className="button button-secondary" onClick={closeBadge}>
            {BADGE.back}
          </button>
        </div>
      </ModalShell>

      {!playing && (
        <div
          className={`${styles.select} ${dialog?.welcome === "picker" ? styles.selectWithWelcome : ""}`}
          role="dialog"
          aria-modal="false"
          aria-labelledby="hero-select-title"
          data-town-first-visit=""
        >
          <div ref={selectBoxRef} className={styles.selectBox}>
            <h2 id="hero-select-title" className={styles.selectTitle}>
              เลือกฮีโร่ของคุณ
            </h2>
            <div className={styles.heroes}>
              {/* A locked hero is not shown at all (Owner, 2026-12-26); `i` stays the HERO_CHOICES index. */}
              {HERO_CHOICES.map((h, i) =>
                heroOpen(i, lanternQuest.lit) ? (
                  <button
                    key={h.id}
                    type="button"
                    className={`${styles.heroCard} ${i === heroIndex ? styles.heroActive : ""}`}
                    aria-pressed={i === heroIndex}
                    onClick={() => (i === heroIndex && art ? startGame(i) : setHeroIndex(i))}
                  >
                    <HeroPreview art={art} index={i} reducedMotion={reducedMotion} />
                    <span>{h.nameTh}</span>
                  </button>
                ) : null,
              )}
            </div>
            <button type="button" className={styles.startButton} disabled={!art} onClick={() => startGame(heroIndex)}>
              เริ่มเดินเล่น
            </button>
            {/*
              How to play, on screen and on the keyboard (Owner, 2026-12-17):
              the keys are the real bindings (KEY_DIR, interact, pressB).
              Floating stick and class attack button (Owner, 2026-12-18).
            */}
            <ul className={styles.controls} aria-label="วิธีเล่น">
              <li>
                <strong>เดิน</strong> แตะค้างแล้วลากจอยบนจอ<span className={styles.keys}> · ลูกศร หรือ WASD</span>
              </li>
              <li>
                <strong>คุย/เปิดประตู</strong> ปุ่ม A<span className={styles.keys}> · Enter หรือ Z</span>
              </li>
              <li>
                <strong>ต่อสู้</strong> ปุ่มโจมตี กดค้างเพื่อชาร์จ<span className={styles.keys}> (X)</span> · แดช<span className={styles.keys}> (Shift)</span> · หลบ<span className={styles.keys}> (C)</span>
              </li>
              <li>
                <strong>แตะจอ</strong> แตะพื้นเพื่อเดิน แตะคนหรือประตูเพื่อใช้ แตะที่ว่างเพื่อปิด
              </li>
            </ul>
            {(artFailed || !art) && <p className={styles.hint}>{artFailed ? "โหลดภาพไม่สำเร็จ ลองรีเฟรชหน้าอีกครั้ง" : "กำลังโหลดภาพ…"}</p>}
          </div>
          {dialog?.welcome === "picker" && dialogBox}
        </div>
      )}

      {dialog && dialog.welcome !== "picker" && dialogBox}

      {playing && (
        <TouchControls
          className={styles.pad}
          rootRef={padRef}
          inert={hudCovered}
          fighting={questFighting(questPhase)}
          heroClass={HERO_CHOICES[heroIndex].attack}
          onDir={onStickDir}
          onStick={onStick}
          onTap={handleTap}
          onA={interact}
          onBDown={bPress}
          onBUp={bRelease}
          onBCancel={onBCancel}
          onDash={dash}
          onDodge={dodge}
          getStatus={getCombatStatus}
          point={drillOn && questPhase === "wave1" && !questPaused ? drillPoint : null}
        />
      )}

      {playing && guideOpen && (
        <div ref={guidePanelRef} tabIndex={-1} className={styles.guide} role="dialog" aria-modal="false" aria-labelledby="town-guide-title">
          <div className={styles.guideHead}>
            <h2 id="town-guide-title" className={styles.guideTitle}>
              ผังเมือง
            </h2>
            <button type="button" className={styles.guideClose} onClick={closeGuide} aria-label="ปิดผังเมือง (เปิดใหม่ได้ที่ปุ่มเมนู)">
              <PixelIcon name="close" />
            </button>
          </div>
          <ul className={styles.guideList}>
            {TOWN_GUIDE.map((g) => (
              <li key={g.buildingId} className={styles.guideRow}>
                <span className={styles.guideText}>
                  <strong>{g.nameTh}</strong>
                  <span>{g.purposeTh}</span>
                </span>
                <span className={styles.guideActions}>
                  <button type="button" className={styles.guideGo} onClick={() => navigateTo(g.buildingId)}>
                    พาไป
                  </button>
                  <button
                    type="button"
                    className={styles.guideOpen}
                    onClick={() => openNow(g.buildingId)}
                    aria-label={`เปิดทันที: ${g.nameTh}`}
                  >
                    เปิดทันที
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {fastwork.enabled && fastwork.href ? (
            <a
              className={styles.guideContact}
              href={fastwork.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (e.detail > 0) focusGame();
              }}
            >
              ติดต่อ (Fastwork)
            </a>
          ) : (
            <button type="button" className={styles.guideContact} disabled>
              ติดต่อ (ยังไม่ตั้งลิงก์)
            </button>
          )}
        </div>
      )}

      {playing && heroMenuOpen && (
        <div ref={heroMenuRef} tabIndex={-1} className={styles.guide} role="dialog" aria-modal="false" aria-labelledby="town-hero-title">
          <div className={styles.guideHead}>
            <h2 id="town-hero-title" className={styles.guideTitle}>
              เปลี่ยนตัวละคร
            </h2>
            <button type="button" className={styles.guideClose} onClick={closeHeroMenu} aria-label="ปิดเมนูเปลี่ยนตัวละคร">
              <PixelIcon name="close" />
            </button>
          </div>
          <div className={styles.heroes}>
            {HERO_CHOICES.map((h, i) =>
              heroOpen(i, lanternQuest.lit) ? (
                <button
                  key={h.id}
                  type="button"
                  className={`${styles.heroCard} ${i === heroIndex ? styles.heroActive : ""}`}
                  aria-pressed={i === heroIndex}
                  onClick={() => pickHero(i)}
                >
                  <HeroPreview art={art} index={i} reducedMotion={reducedMotion} small />
                  <span>{h.nameTh}</span>
                </button>
              ) : null,
            )}
          </div>
        </div>
      )}

      <div className={styles.toast} role="status" aria-live="polite" data-empty={toast ? undefined : "true"}>
        {toast}
      </div>

      <div className={styles.readyNote} data-empty={readyNote ? undefined : "true"}>
        <p role="status" aria-live="polite">
          {readyNote ? <KeepWords text={readyNote.text} /> : null}
        </p>
        {readyNote && (
          <>
            <button
              type="button"
              onClick={() => {
                setReadyNoteOff(true);
                walkTo(readyNote.goal);
              }}
            >
              {bookCopy.go}
            </button>
            <button
              type="button"
              onClick={() => {
                setReadyNoteOff(true);
                focusGame();
              }}
            >
              {questCopy.ui.x9Choice.no}
            </button>
          </>
        )}
      </div>

      <p ref={promptBarRef} className={styles.promptBar} aria-hidden="true" hidden />

      {openBook && art && (
        <LazyBoundary onFail={closeBook}>
          <StampBook
            art={art}
            earned={stampBook.earned}
            fresh={openBook}
            book={stampBook.book}
            reducedMotion={reducedMotion}
            onChange={changeBook}
            onGo={(place) => {
              setOpenBook(null);
              navigateTo(place);
              focusGame();
            }}
            onFestival={() => startFeast("festival")}
            onCard={() => startFeast("card")}
            onClose={closeBook}
          />
        </LazyBoundary>
      )}
      {feast === "festival" && art && (
        <LazyBoundary onFail={closeFeast}>
          <Festival
            label={festivalCopy.label}
            leave={festivalCopy.leave}
            lines={festivalCopy.lines}
            scene={(on) => (
              <FestivalScene art={art} season={env.season} heroIndex={heroIndex} reducedMotion={reducedMotion} {...on} />
            )}
            onEnd={() => setFeast("card")}
          />
        </LazyBoundary>
      )}
      {feast === "lantern" && art && (
        <LazyBoundary onFail={closeFeast}>
          <Festival
            label={lanternCopy.label}
            leave={lanternCopy.leave}
            lines={lanternCopy.lines}
            opening={lanternOpening ? lanternCopy.opening : undefined}
            openingSeconds={lanternOpening ? lanternCopy.openingSeconds : undefined}
            scene={(on) => (
              <LanternScene
                art={art}
                season={env.season}
                heroIndex={heroIndex}
                reducedMotion={reducedMotion}
                stamps={stampBook.earned}
                tank={keepRef.current.tank}
                {...on}
              />
            )}
            onEnd={(done) => {
              if (!lanternQuestRef.current.revealed) startFeast("reveal");
              else if (done) startFeast("poster");
              else closeFeast();
            }}
          />
        </LazyBoundary>
      )}
      {feast === "reveal" && art && (
        <LazyBoundary
          onFail={() => {
            revealFailedRef.current = true;
            closeFeast();
          }}
        >
          <RewardReveal
            art={art}
            heroIndex={heroIndex}
            name={stampBook.book.name}
            nick={wantedNick}
            reducedMotion={reducedMotion}
            onOutfit={() => changeLanternQuest(setOutfit(lanternQuestRef.current, true))}
            onPlayCat={() => {
              changeLanternQuest(markRevealed(lanternQuestRef.current));
              const catIndex = HERO_CHOICES.findIndex((h) => h.lockedUntilLit);
              if (catIndex >= 0) pickHero(catIndex);
              closeFeast();
            }}
            onDone={() => {
              changeLanternQuest(markRevealed(lanternQuestRef.current));
              closeFeast();
            }}
          />
        </LazyBoundary>
      )}
      {feast === "poster" && art && (
        <LazyBoundary onFail={closeFeast}>
          <LanternPoster
            art={art}
            heroIndex={heroIndex}
            name={stampBook.book.name}
            nick={wantedNick}
            known={partnerKnown(lanternQuest.revealed, heroIndex)}
            onName={(name) => changeBook({ name })}
            onAgain={() => startFeast("lantern")}
            onClose={closeFeast}
          />
        </LazyBoundary>
      )}
      {feast === "card" && art && (
        <LazyBoundary onFail={closeFeast}>
          <HonoraryCard
            art={art}
            season={env.season}
            heroIndex={heroIndex}
            name={stampBook.book.name}
            onName={(name) => changeBook({ name })}
            onAgain={() => startFeast("festival")}
            onClose={closeFeast}
          />
        </LazyBoundary>
      )}

      {questBookOpen && (
        <LazyBoundary onFail={() => setQuestBookOpen(false)}>
          <QuestBook
            quest={lanternQuest}
            onGo={(goal) => {
              setQuestBookOpen(false);
              walkTo(goal);
            }}
            onFishBook={
              Object.keys(fishBookData.best).length > 0
                ? () => {
                    setQuestBookOpen(false);
                    refreshFish();
                    townAudio.play("open");
                    setFishBook({ feed: null, back: null });
                  }
                : undefined
            }
            onLantern={lanternQuest.lit ? () => startFeast("lantern") : undefined}
            onPoster={lanternQuest.lit ? () => startFeast("poster") : undefined}
            onClose={() => {
              setQuestBookOpen(false);
              townAudio.play("close");
              if (!restoreOpenerOrGame()) focusGame();
            }}
          />
        </LazyBoundary>
      )}

      {fishBook && (
        <LazyBoundary
          onFail={() => {
            setFishBook(null);
            focusGame();
          }}
        >
          <FishBook
            book={fishBookData}
            keep={fishKeep}
            feed={fishBook.feed}
            onKeep={updateKeep}
            onFeed={(index) => {
              const cat = fishBook.feed;
              if (!cat) return;
              const res = feedCat(keepRef.current, cat, index, Math.random);
              updateKeep(res.keep);
              setFishBook(null);
              townAudio.play("meow");
              setChoiceIndex(0);
              setDialog({
                speaker: "แมว",
                text: feedLine(cat, res.gain, res.gift),
                isJai: false,
                choices: [{ id: "close", label: "ปิด" }],
              });
            }}
            onClose={() => {
              const back = fishBook.back;
              setFishBook(null);
              if (back) {
                setFishing(back);
              } else {
                townAudio.play("close");
                if (!restoreOpenerOrGame()) focusGame();
              }
            }}
          />
        </LazyBoundary>
      )}

      {fishing && art && (
        <LazyBoundary
          onFail={() => {
            setFishing(null);
            focusGame();
          }}
        >
          <FishingHost
            art={art}
            heroIndex={heroIndex}
            portrait={<JaiPortrait art={art} />}
            trip={fishing}
            quest={
              questStatus(lanternQuest, "fish") === "active" ||
              questStatus(lanternQuest, "fish") === "ready"
                ? { n: lanternQuest.fish }
                : null
            }
            onLand={() => changeLanternQuest(landQuestFish(lanternQuestRef.current))}
            onBook={() => {
              const back = fishing;
              setFishing(null);
              refreshFish();
              townAudio.play("open");
              setFishBook({ feed: null, back });
            }}
            onClose={() => {
              setFishing(null);
              refreshFish();
              townAudio.play("close");
              if (!restoreOpenerOrGame()) focusGame();
            }}
          />
        </LazyBoundary>
      )}

      {playing && !guideOpen && !heroMenuOpen && !questActive(questPhase) && (
        <div ref={menuWrapRef} className={styles.edgeTabs} inert={hudCovered}>
          <button
            ref={menuToggleRef}
            type="button"
            className={`${styles.guideTab} ${menuOpen ? styles.guideTabOpen : ""}`}
            onClick={toggleMenu}
            aria-expanded={menuOpen}
            aria-controls="town-menu"
          >
            เมนู
          </button>
          {menuOpen && (
            <div ref={menuListRef} id="town-menu" className={styles.menuList} role="group" aria-label="เมนูเมือง">
              {/* Owner, 2026-12-26: stamp book and quest book moved inside #town-menu to clear the screen. */}
              <button
                type="button"
                className={styles.menuItem}
                data-full={stampBook.earned.length === STAMP_PLACES.length}
                onClick={() => {
                  setMenuOpen(false);
                  showBook();
                }}
                aria-label={bookCopy.buttonLabel(stampBook.earned.length, STAMP_PLACES.length)}
              >
                <span className={styles.bookIcon} aria-hidden="true" />
                <span>
                  {bookCopy.button} <strong>{`${stampBook.earned.length}/${STAMP_PLACES.length}`}</strong>
                  {stampBook.earned.length === STAMP_PLACES.length && <strong>{bookCopy.complete}</strong>}
                </span>
              </button>
              {lanternQuest.accepted.length > 0 && (
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    captureOpener();
                    setMenuOpen(false);
                    setQuestBookOpen(true);
                    townAudio.play("open");
                  }}
                >
                  {questCopy.ui.x5}
                </button>
              )}
              <button
                type="button"
                className={styles.menuItem}
                onClick={menuToggle(toggleMusic)}
                aria-pressed={musicOn}
                aria-label={musicOn ? "เพลง เปิดอยู่ กดเพื่อปิด" : "เพลง ปิดอยู่ กดเพื่อเปิด"}
              >
                <span>เพลง</span>
                <OnOff on={musicOn} />
              </button>
              {townTheme && (
                <button type="button" className={styles.menuItem} onClick={menuToggle(toggleTheme)} aria-pressed={townTheme.on}>
                  <span>เพลงเมืองที่คุณแต่ง</span>
                  <OnOff on={townTheme.on} />
                </button>
              )}
              <button
                type="button"
                className={styles.menuItem}
                onClick={menuToggle(toggleSound)}
                aria-pressed={soundOn}
                aria-label={soundOn ? "เสียงเอฟเฟค เปิดอยู่ กดเพื่อปิด" : "เสียงเอฟเฟค ปิดอยู่ กดเพื่อเปิด"}
              >
                <span>เสียงเอฟเฟค</span>
                <OnOff on={soundOn} />
              </button>
              <button type="button" className={styles.menuItem} onClick={(e) => openHeroMenu(e.detail === 0)}>
                เปลี่ยนตัวละคร
              </button>
              {lanternQuest.lit && (
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={menuToggle(() => {
                    changeLanternQuest(setOutfit(lanternQuestRef.current, !lanternQuestRef.current.outfit));
                    townAudio.play("menu");
                  })}
                  aria-pressed={lanternQuest.outfit}
                >
                  <span>{lanternCopy.outfit}</span>
                  <OnOff on={lanternQuest.outfit} />
                </button>
              )}
              <button type="button" className={styles.menuItem} onClick={(e) => openGuide(e.detail === 0)}>
                ผังเมือง
              </button>
              <button
                type="button"
                className={styles.menuItem}
                onClick={onRestartClick}
                aria-label={
                  restartArmed
                    ? "ยืนยันเริ่มใหม่: ลบเซฟทั้งหมด กดอีกครั้ง"
                    : "เริ่มใหม่: กลับลานเมืองและเลือกฮีโร่ใหม่"
                }
              >
                {restartArmed ? "กดอีกครั้งเพื่อลบเซฟ" : "เริ่มใหม่"}
              </button>
            </div>
          )}
        </div>
      )}

      {loading && <TownLoading
          artReady={Boolean(art) || artFailed}
          reducedMotion={reducedMotion}
          soundOn={soundOn || musicOn}
          onSound={chooseSound}
          onDone={() => setLoading(false)}
        />}

      <p className={styles.credit}>
        <span className={styles.creditFull}>Art by TheTogi (Starter Village) · Puny Characters by Shade (CC0) · Ninja Adventure by Pixel-boy and AAA (CC0)</span>
        <span className={styles.creditShort}>Art: TheTogi · Shade (CC0) · Pixel-boy & AAA (CC0)</span>
      </p>
    </div>
  );
}

/** "on/off" with the current state lit, as the Owner named the items (2026-12-17). */
function OnOff({ on }: { on: boolean }) {
  return (
    <span className={styles.onOff} aria-hidden="true">
      <span className={on ? styles.onOffLit : undefined}>on</span>/<span className={on ? undefined : styles.onOffLit}>off</span>
    </span>
  );
}

/** Small looping walk preview for the hero picker. */
function HeroPreview({
  art,
  index,
  reducedMotion,
  small = false,
}: {
  art: TownArt | null;
  index: number;
  reducedMotion: boolean;
  small?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx || !art) return;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    const draw = (now: number) => {
      t += (now - last) / 1000;
      last = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      drawActorOnly(ctx, art, HERO_CHOICES[index].sprite, "down", !reducedMotion, t, 8, 8);
      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [art, index, reducedMotion]);
  return (
    <canvas
      ref={ref}
      width={96}
      height={96}
      className={`${styles.heroCanvas} ${small ? styles.heroCanvasSmall : ""}`}
      aria-hidden="true"
    />
  );
}

/** Jai for the dialog box: the standing sprite, enlarged 5x. */
function JaiPortrait({ art }: { art: TownArt | null }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    // Redrawn every frame from CPU-backed sheets: on the GPU each frame uploads one (Owner 2026-12-27: tablet flicker while talking).
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx || !art) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const start = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      // The whole little figure with the mug in his hand: the drawn part of
      // the "down" frame spans cell px x 2..22 and y 8..23 (steam included),
      // so 4x scale in this 96x80 canvas shows it all.
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      drawActorOnly(ctx, art, JAI_SPRITE, "down", false, 0, 7, 1, (now - start) / 1000, reduced);
      // Only the steam moves; with reduced motion it is drawn once.
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(raf);
  }, [art]);
  return <canvas ref={ref} width={96} height={80} className={styles.portraitCanvas} />;
}

/** Item card showing the lucky rod drawn by the same code as the fishing mini-game. */
function RodItemCard({ label }: { label: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d", { willReadFrequently: drawsOnCpu() });
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    drawRodItem(ctx);
  }, []);
  return (
    <div className={styles.itemCard}>
      <canvas
        ref={ref}
        width={ROD_ITEM.w}
        height={ROD_ITEM.h}
        className={styles.itemCanvas}
        role="img"
        aria-label={label}
      />
    </div>
  );
}

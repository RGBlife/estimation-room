import { useEffect, useRef, useState } from 'react';
import type { CardValue } from '../../types/room.ts';
import type { DeckDefinition } from './decks.ts';
import type { DistributionGroup, CustomVoteGroup } from './stats.ts';
import CustomVoteInput from './CustomVoteInput.tsx';
import CustomResultsList from './CustomResultsList.tsx';
import NextRoundAction, { type NextTicket } from './NextRoundAction.tsx';

const MAX_BAR_HEIGHT = 64;
const MIN_BAR_HEIGHT = 18;
const STAGGER_MS = 45;

// On a short screen the results panel is competing with the seats for the same
// pixels, and the seats lose -- the bottom row ends up behind the panel at the
// exact moment the reveal makes it worth looking at. Below this height the
// panel switches to a compact form: shorter bars, tighter gaps, and the
// divider dropped. Above it nothing changes.
const COMPACT_RESULTS_BELOW = 820;
const COMPACT_MAX_BAR_HEIGHT = 40;

function useIsShortViewport(): boolean {
  const [short, setShort] = useState(
    () => typeof window !== 'undefined' && window.innerHeight < COMPACT_RESULTS_BELOW,
  );
  useEffect(() => {
    const onResize = () => setShort(window.innerHeight < COMPACT_RESULTS_BELOW);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return short;
}

interface DistributionBarProps {
  deck: DeckDefinition;
  distribution: DistributionGroup[];
  hasAverage: boolean;
  average: string | null;
  isWideSpread: boolean;
  mode: string | null;
  modeIsTie: boolean;
  flaggedCount: number;
  onStartNextRound: () => void;
  nextTicket?: NextTicket | null;
  hoveredValue: CardValue | null;
  onHoverValue: (value: CardValue | null) => void;
}

function DistributionBar({
  deck, distribution, hasAverage, average, isWideSpread, mode, modeIsTie, flaggedCount,
  onStartNextRound, nextTicket, hoveredValue, onHoverValue,
}: DistributionBarProps) {
  const maxCount = Math.max(1, ...distribution.map(d => d.count));
  const totalVotes = distribution.reduce((sum, d) => sum + d.count, 0);
  const numeric = distribution.map(d => d.value).filter(value => /^\d+\+?$/.test(value));
  const leaders = distribution.filter(d => d.isTop);
  const showSummary = deck.resultKind === 'average' ? hasAverage : !!mode || modeIsTie;
  const questions = distribution.find(group => group.value === '?')?.count ?? 0;
  const coffee = distribution.find(group => group.value === '☕')?.count ?? 0;
  const short = useIsShortViewport();
  const maxBar = short ? COMPACT_MAX_BAR_HEIGHT : MAX_BAR_HEIGHT;
  return (
    <div className={`sp-results flex flex-col items-center py-1 ${short ? 'gap-2' : 'gap-3.5'}`}>
      {/* Tighter column spacing on narrow screens: at 22px between 38px bars
          each column costs 60px, so a 13-value deck wrapped to three rows and
          the bar grew tall enough to bury the seats behind it. */}
      <div className="sp-histogram flex flex-wrap items-end justify-center gap-x-3 gap-y-4 sm:gap-5.5">
        {distribution.map((d, i) => {
          const dimmed = hoveredValue != null && hoveredValue !== d.value;
          return (
            <div
              key={d.value}
              className="sp-dist-column flex cursor-default flex-col items-center gap-1.5 transition-opacity duration-150"
              onMouseEnter={() => onHoverValue(d.value)}
              onMouseLeave={() => onHoverValue(null)}
              style={{ opacity: dimmed ? 0.35 : 1, animationDelay: `${i * STAGGER_MS}ms` }}
            >
              <div
                className={`sp-dist-bar flex w-[38px] items-center justify-center rounded-tl-md rounded-tr-md ${d.isTop ? 'sp-dist-bar-top bg-sp-accent' : 'bg-sp-bar-track'}`}
                style={{
                  height: Math.round(MIN_BAR_HEIGHT + (d.count / maxCount) * (maxBar - MIN_BAR_HEIGHT)),
                  animationDelay: `${i * STAGGER_MS}ms`,
                }}
              >
                <span className={`font-sp-mono text-[11px] font-bold ${d.isTop ? 'text-sp-bg' : 'text-sp-text-dim'}`}>{d.count}</span>
              </div>
              <div className="font-sp-mono text-sm font-bold text-sp-text">{d.value}</div>
            </div>
          );
        })}

      </div>
      {showSummary && (
        <div className="sp-result-summary">
          {deck.resultKind === 'average' ? <>
            <strong>{leaders.length === 1
              ? `${distribution.length === 1 && totalVotes > 1 ? 'Unanimous' : 'Most picked'} · ${leaders[0].value}`
              : leaders.length === distribution.length ? 'Even split' : `Tie · ${leaders.map(d => d.value).join(' / ')}`}</strong>
            <span><span>{average}</span> <span>average</span></span>
          </> : <>
            <strong>{modeIsTie ? 'Tie' : mode}</strong>
            {mode && <span>most picked</span>}
          </>}
        </div>
      )}

      {!isWideSpread && !flaggedCount && (questions > 0 || coffee > 0) && (
        <div className="text-sm text-sp-text-dim">
          {questions > 0 ? 'What needs clarifying?' : 'Time for a break?'}
        </div>
      )}
      {isWideSpread && (
        <div
          className="sp-dist-average rounded-lg border border-sp-warn-border bg-sp-warn-bg px-3.5 py-1.5 text-sm font-semibold text-sp-warn-text"
          style={{ animationDelay: `${distribution.length * STAGGER_MS + 80}ms` }}
        >Wide spread{numeric.length > 1 && ` · ${numeric[0]} to ${numeric.at(-1)}`}. Discuss before moving on.</div>
      )}

      {flaggedCount > 0 && (
        <div
          className="sp-dist-average rounded-lg border border-sp-warn-border bg-sp-warn-bg px-3.5 py-1.5 text-sm font-semibold text-sp-warn-text"
          style={{ animationDelay: `${distribution.length * STAGGER_MS + 80}ms` }}
        >⚠ {flaggedCount === totalVotes
          ? 'Everyone flagged this as needing to be broken down'
          : `${flaggedCount} of ${totalVotes} flagged this as needing to be broken down`}</div>
      )}

      <NextRoundAction onStartNextRound={onStartNextRound} nextTicket={nextTicket} />
    </div>
  );
}

interface VoteCardRowProps {
  deck: DeckDefinition;
  myVote: CardValue | null;
  onSelect: (value: CardValue) => void;
  exiting?: boolean;
  // Only the very first mount plays the entrance stagger — switching decks
  // mid-round re-renders this row with new card values, and replaying the
  // full staggered entrance on every switch reads as a jarring flicker
  // rather than a deliberate transition.
  animate?: boolean;
}

function VoteCardRow({ deck, myVote, onSelect, exiting, animate }: VoteCardRowProps) {
  const values = deck.values ?? [];
  return (
    <>
      <span id="sp-vote-label" className="sr-only">Your vote</span>
      <span className="sp-vote-prompt" aria-live="polite">{myVote == null ? 'Choose your estimate' : `You voted ${myVote}`}</span>
      <div role="group" aria-labelledby="sp-vote-label" data-deck={deck.id} className="sp-hand flex flex-wrap justify-center gap-2">
        {values.map((spec, i) => {
          const { value, wide, warn } = spec;
          const selected = value === myVote;
          const shapeClass = wide
            ? 'h-[58px] w-[42px] flex items-center justify-center px-1 py-1 text-[7px] leading-[1.4] whitespace-normal break-words'
            : 'h-[58px] w-[42px] text-base whitespace-nowrap';
          const colorClass = selected
            ? warn
              ? 'border-2 border-sp-accent bg-sp-warn-bg text-sp-warn-text shadow-[0_0_0_3px_var(--sp-accent-glow)]'
              : 'border-2 border-sp-accent bg-sp-accent-panel text-sp-accent-on-card shadow-[0_0_0_3px_var(--sp-accent-glow)]'
            : warn
              ? 'border-[1.5px] border-dashed border-sp-warn-border bg-sp-warn-bg text-sp-warn-text'
              : 'border-[1.5px] border-sp-border-strong bg-sp-card-bg text-sp-text-dim';
          const animClass = exiting ? 'sp-vote-card-exit' : animate ? 'sp-vote-card-enter' : '';
          return (
            <button
              key={value}
              onClick={() => onSelect(value)}
              aria-label={value}
              aria-pressed={selected}
              data-card-value={value}
              className={`sp-vote-card ${/^[0-9]+$/.test(value) ? 'sp-number-card' : ''} cursor-pointer rounded-lg font-sp-mono font-bold transition-[transform,border-color] duration-150 ${shapeClass} ${colorClass} ${animClass}`}
              style={{
                transform: selected && !exiting ? 'translateY(-6px)' : undefined,
                animationDelay: animate ? `${(exiting ? values.length - 1 - i : i) * 20}ms` : undefined,
              }}
            >{value}</button>
          );
        })}
      </div>
    </>
  );
}

interface VotingBarProps {
  deck: DeckDefinition;
  isObserver: boolean;
  myVote: CardValue | null;
  isRevealed: boolean;
  onSelect: (value: CardValue) => void;
  onJoinVoting: () => void;
  distribution: DistributionGroup[];
  customGroups: CustomVoteGroup[];
  hasAverage: boolean;
  average: string | null;
  isWideSpread: boolean;
  mode: string | null;
  modeIsTie: boolean;
  flaggedCount: number;
  onStartNextRound: () => void;
  // The host's next backlog ticket, when one is waiting.
  nextTicket?: NextTicket | null;
  hoveredValue: CardValue | null;
  onHoverValue: (value: CardValue | null) => void;
  onHeightChange?: (height: number) => void;
}

export default function VotingBar({
  deck, isObserver, myVote, isRevealed, onSelect, onJoinVoting,
  distribution, customGroups, hasAverage, average, isWideSpread, mode, modeIsTie, flaggedCount,
  onStartNextRound, nextTicket, hoveredValue, onHoverValue, onHeightChange,
}: VotingBarProps) {
  const isCustom = deck.values === null;

  // The card row's entrance stagger should only play once per voting round
  // (initial mount / after a reveal cycle resets it) -- not every time the
  // host switches decks, which would otherwise replay the full staggered
  // animation and read as a flicker rather than a deliberate transition.
  const hasAnimatedRef = useRef(false);
  const playEntrance = !hasAnimatedRef.current;
  useEffect(() => {
    hasAnimatedRef.current = true;
  }, []);
  useEffect(() => {
    if (!isRevealed) hasAnimatedRef.current = false;
  }, [isRevealed]);

  // Reports this bar's real height so SeatTable can reserve exactly enough
  // clearance above it — the bar grows a lot taller once the distribution
  // panel replaces the vote-card row, and measuring beats guessing.
  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = barRef.current;
    if (!node || !onHeightChange) return;
    // Border-box height, not contentRect: contentRect excludes this bar's
    // py-3 and its top border, so it under-reported by ~25px and the table
    // reserved that much too little clearance.
    const observer = new ResizeObserver(() => onHeightChange(node.getBoundingClientRect().height));
    observer.observe(node);
    return () => observer.disconnect();
  }, [onHeightChange]);

  const awaitingLateVote = isRevealed && !isObserver && myVote == null;
  const results = (
    deck.resultKind === 'freeText' ? (
      <CustomResultsList groups={customGroups} onStartNextRound={onStartNextRound} nextTicket={nextTicket} />
    ) : (
      <DistributionBar
        deck={deck}
        distribution={distribution}
        hasAverage={hasAverage}
        average={average}
        isWideSpread={isWideSpread}
        mode={mode}
        modeIsTie={modeIsTie}
        flaggedCount={flaggedCount}
        onStartNextRound={onStartNextRound}
        nextTicket={nextTicket}
        hoveredValue={hoveredValue}
        onHoverValue={onHoverValue}
      />
    )
  );

  return (
    // Capped and scrollable rather than growing without bound: on a phone the
    // revealed distribution panel can otherwise fill most of the viewport,
    // and SeatTable reserves matching clearance, which pushed the table
    // itself off screen.
    <div
      ref={barRef}
      className="sp-voting-dock fixed right-0 bottom-0 left-0 flex max-h-[34dvh] flex-wrap items-center justify-center gap-5 overflow-x-hidden overflow-y-auto border-t border-sp-border bg-sp-panel px-5 py-3 sm:max-h-[52dvh]"
    >
      {isRevealed ? (
        awaitingLateVote ? (
          <div className="flex w-full flex-col items-center gap-3">
            <div className="text-center" role="status">
              <p className="text-sm font-semibold text-sp-text">Still time for your estimate</p>
              <p className="mt-1 text-xs text-sp-text-faint">Your vote will appear straight away.</p>
            </div>
            <div className="flex w-full flex-wrap items-center justify-center gap-3">
              {isCustom ? <CustomVoteInput myVote={null} onSubmit={onSelect} />
                : <VoteCardRow deck={deck} myVote={null} onSelect={onSelect} />}
            </div>
            <details className="w-full text-center">
              <summary className="cursor-pointer py-1 text-xs font-semibold text-sp-text-dim">Current results</summary>
              {results}
            </details>
          </div>
        ) : results
      ) : !isObserver ? (
        isCustom ? (
          <CustomVoteInput myVote={myVote} onSubmit={onSelect} />
        ) : (
          <VoteCardRow deck={deck} myVote={myVote} onSelect={onSelect} animate={playEntrance} />
        )
      ) : (
        <>
          <span className="text-sm text-sp-text-faintest">You're observing this round — no vote needed.</span>
          <button onClick={onJoinVoting} className="cursor-pointer rounded-md border border-sp-border-strong bg-transparent px-3.5 py-1.5 font-sp-font text-sm text-sp-text-dim">Join voting</button>
        </>
      )}
    </div>
  );
}

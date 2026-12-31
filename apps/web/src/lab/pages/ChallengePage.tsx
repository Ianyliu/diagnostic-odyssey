import { useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { focusTarget } from "../../data/fragmentNavigation";
import { answerChallenge } from "../answers";
import { AT_ONCE, agreementFrom, attackText, conditionsFrom, consequence, limitsMoved, newGame, playRound, reliesOn, replyText, roundText, roundsKey } from "../challengeGame";
import { scale, useWidth } from "../components/figure";
import { LabPage } from "../components/LabFrame";
import { BREAK_REASONS, UNKNOWN_LABELS, count, joinWords, lowerFirst, money, promisePartText, unknownValue, upperFirst } from "../format";
import { editPlan } from "../labEdits";
import { inputSignature, labStore, type Game } from "../labStore";
import { findAttack, repliesTo, type Attack, type GameState, type Reply } from "../model/challenge";
import { evaluate, type UnknownKey } from "../model/plan";
import type { Lab } from "../useLab";

export function ChallengePage({ lab }: { lab: Lab }) {
  const opening = useMemo(() => answerChallenge(lab), [lab]);
  const heading = useRef<HTMLHeadingElement>(null);
  const signature = inputSignature(lab);
  const { agreed, game: stored } = lab.state;
  const game = stored && stored.signature === signature ? stored : newGame(lab, opening.attack?.keys.length ?? 1);
  const attack = useMemo(() => (opening.broken.length > 0 ? null : findAttack(game.state)), [game.state, opening.broken.length]);
  // Once everything of this size is answered, stop and say so. Going further is the analyst's choice.
  const resting = attack !== null && attack.keys.length > game.level;
  // Rounds played after keeping are not in the commitment until they are kept too.
  const kept = agreed?.signature === signature && agreed.rounds === roundsKey(game.rounds) && game.rounds.length > 0;
  const relies = reliesOn({ conditions: conditionsFrom(game.rounds, "confirm-first"), watch: conditionsFrom(game.rounds, "watch"), acceptedRisks: game.state.accepted });

  const toHeading = () => requestAnimationFrame(() => { if (heading.current) focusTarget(heading.current); });
  const show = (next: Game) => { labStore.set({ game: next }); toHeading(); };
  const answerWith = (reply: Reply) => { if (attack) show(playRound(game, attack, reply)); };
  const keep = () => {
    const result = agreementFrom(game);
    const { places, fixedCost, costPerPerson, core, rate } = game.state.plan;
    // Leave an unchanged plan unpinned, so it keeps following Strategy Lab.
    if (places !== lab.plan.places || fixedCost !== lab.plan.fixedCost || costPerPerson !== lab.plan.costPerPerson) {
      editPlan(lab, { plan: { places, fixedCost, costPerPerson, core, rate } });
    }
    labStore.set({ promise: game.state.promise, agreed: result.agreed, game: result.game });
    toHeading();
  };

  return (
    <LabPage
      id="challenge" lab={lab} answer={opening.sentence}
      limits={<>
        <p>This is a search, not an AI. It looks only inside your ranges for the fewest things that break the promise. Among those it takes the one needing the smallest shift, moving each unknown the same share of the way from your best guess to its bad end.</p>
        <p>It says what could break the plan, not how likely that is. If it finds nothing, the plan is only as safe as your ranges are honest.</p>
      </>}
    >
      {opening.broken.length > 0 ? (
        <p className="lab-note"><strong>There is nothing to challenge yet.</strong> The plan breaks its own promise at your best guess. Change the plan or the promise first.</p>
      ) : (
        <section className="lab-arena" aria-labelledby="challenge-round">
          {attack && !resting ? (
            <>
              <h2 id="challenge-round" ref={heading} tabIndex={-1}>Challenge {game.rounds.length + 1}</h2>
              <p className="lab-attack">
                {attack.keys.length === 1 ? "What if " : "What if, all at once, "}{attackText(attack, game.state.world, game.state.plan.costPerPerson, "breaking")}? {BREAK_REASONS[attack.part]}.
              </p>
              <p className="lab-lead">
                Your range goes further, to where {attackText(attack, game.state.world, game.state.plan.costPerPerson, "worst")}. {consequence(attack)} {lab.examples.promise.includes(attack.part) ? "The example promise is" : "You promised"} to {promisePartText(attack.part, game.state.promise[attack.part]!)}.
              </p>
              <div className="lab-tracks">
                {attack.keys.map(key => <AttackTrack key={key} unknown={key} attack={attack} state={game.state} />)}
              </div>
              <h3>What do you do?</h3>
              <div className="lab-replies">
                {repliesTo(game.state, attack).map(reply => {
                  const text = replyText({ attack, reply: reply.kind, before: reply.before, after: reply.after, unit: game.state.plan.costPerPerson, running: reply.next.plan.fixedCost });
                  return (
                    <button key={reply.kind} type="button" className="lab-reply" onClick={() => answerWith(reply)}>
                      <strong>{text.title}</strong><span>{text.detail}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <h2 id="challenge-round" ref={heading} tabIndex={-1}>{game.rounds.length === 0 ? "Nothing found" : `After ${game.rounds.length === 1 ? "one challenge" : `${game.rounds.length} challenges`}`}</h2>
              <Strength takes={attack ? attack.keys.length : null} />
              <p className="lab-attack">
                {relies.length > 0 && `If ${joinWords(relies)}, `}
                {(text => (relies.length > 0 ? text : upperFirst(text)))(attack ? `it takes ${AT_ONCE[attack.keys.length]}.` : "nothing else inside your ranges breaks it.")}
              </p>
              {relies.length > 0 && <p className="lab-lead">Until then, nothing has changed: {lowerFirst(opening.sentence)}</p>}
              <div className="lab-actions">
                {game.rounds.length > 0 && (kept
                  ? <Link className="button" to="/lab/commitment">See it in the commitment</Link>
                  : <button type="button" className="button" onClick={keep}>Keep these decisions</button>)}
                {attack && <button type="button" className="button secondary" onClick={() => show({ ...game, level: attack.keys.length })}>Try {AT_ONCE[attack.keys.length]}</button>}
              </div>
            </>
          )}
        </section>
      )}

      {game.rounds.length > 0 && (
        <section className="lab-section" aria-labelledby="challenge-log">
          <h2 id="challenge-log">What you decided</h2>
          <ol className="lab-log">
            {game.rounds.map((round, index) => {
              const text = replyText(round);
              return <li key={index}><span>{roundText(round)}</span><strong>{text.title}.</strong> {text.detail}.</li>;
            })}
          </ol>
          {limitsMoved(game) && <p className="lab-note">Later decisions moved some of these limits. The commitment uses the limits of the plan you ended with.</p>}
          <Change lab={lab} game={game} />
          <div className="lab-actions">
            <button type="button" className="text-button" onClick={() => labStore.set({ game: null })}>Start again</button>
          </div>
        </section>
      )}
    </LabPage>
  );
}

/** Four marks, one for each unknown: how many have to go wrong together. */
function Strength({ takes }: { takes: number | null }) {
  return (
    <svg className="lab-strength" width={196} height={40} aria-hidden="true">
      {[0, 1, 2, 3].map(index => (
        <circle key={index} className={takes !== null && index < takes ? "lab-hit" : "lab-hit-open"} cx={20 + index * 50} cy={20} r={15} />
      ))}
    </svg>
  );
}

function Change({ lab, game }: { lab: Lab; game: Game }) {
  const { plan, world } = game.state;
  if (plan.places === lab.plan.places && plan.fixedCost === lab.plan.fixedCost && plan.costPerPerson === lab.plan.costPerPerson) return null;
  const before = evaluate(lab.plan, lab.world), after = evaluate(plan, world);
  return (
    <p className="lab-note">
      At your best guess the plan now serves {count(after.served)} people for {money(after.cost)}. Before these decisions it was {count(before.served)} for {money(before.cost)}.
    </p>
  );
}

function AttackTrack({ unknown, attack, state }: { unknown: UnknownKey; attack: Attack; state: GameState }) {
  const [ref, width] = useWidth(600);
  const range = state.ranges[unknown];
  const x = scale(range, 8, width - 8);
  const best = x.at(state.world[unknown]), hit = x.at(attack.breaking[unknown]), end = x.at(attack.worst[unknown]);
  const safeEnd = end < hit ? width - 8 : 8;
  const show = (value: number) => unknownValue(unknown, value, state.plan.costPerPerson);
  const anchor = (at: number) => (at < 76 ? "start" : at > width - 76 ? "end" : "middle");
  const place = (at: number) => (at < 76 ? 2 : at > width - 76 ? width - 2 : at);
  // Two rows when the labels would touch.
  const close = Math.abs(best - hit) < 190;
  return (
    <div ref={ref}>
      <span className="lab-track-name">{UNKNOWN_LABELS[unknown]}</span>
      <svg width={width} height={close ? 74 : 56} role="img" aria-label={`${UNKNOWN_LABELS[unknown]}: best guess ${show(state.world[unknown])}, breaks at ${show(attack.breaking[unknown])}, your range goes to ${show(attack.worst[unknown])}.`}>
        <line className="lab-range-line" x1={safeEnd} x2={hit} y1={16} y2={16} />
        <line className="lab-range-line is-out" x1={hit} x2={end} y1={16} y2={16} />
        <line className="lab-break" x1={hit} x2={hit} y1={5} y2={27} />
        <circle className="lab-guess" cx={best} cy={16} r={6} />
        <text className="lab-break-label" x={place(hit)} y={46} textAnchor={anchor(hit)}>breaks at {show(attack.breaking[unknown])}</text>
        <text className="lab-tick" x={place(best)} y={close ? 66 : 46} textAnchor={anchor(best)}>best guess {show(state.world[unknown])}</text>
      </svg>
    </div>
  );
}

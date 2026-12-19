# How does the run end?

Type: grilling
Status: resolved
Blocked by: 05

## Question

[How do the Player, Title and Win screens look in 3D?](05-shell-look.md) settled the Win: the live chamber, Pip's `win` clip, and v2's rays (gold on every Win, fire on the final Win). After level 10's final Win the iris closes and the run returns to the Title. What's left is the run's _ending_ itself:

- **The final Win's copy.** v2's "THE FINAL CHAMBER AWAITS" / "TAP TO DESCEND" points at a boss that isn't in M3. The prototype's placeholder was "THE TEMPLE IS YOURS" / "Every chamber cleared. Back to the entrance…". What does it say, and does it show the run's total (coins banked this run, the player's total gold)?
- **The final Win's beat.** Is it the ordinary Win with fire rays and different copy, or does it hold longer, ignore input for longer, or add anything (the push-in further, a second pose)? Everything must stay inside the rig guard and the colour reservations, as amended by ticket 05.
- **Level 10's dressing.** Does the last chamber get anything of its own (decor, vines, the chest's look), or is it a generated chamber like the rest?
- **Back to the Title.** Which player is selected, and does the Title acknowledge a finished run?

## Answer

Decided with the human (grilling, 2026-12-19). v2's real run ending is the Boss's victory screen (`Boss.js:_showVictoryScreen`: "THE TEMPLE IS YOURS", gold rays, a sparkle burst, "PLAY AGAIN" → Title with the seeds reset). v2's level-8 Win ("THE FINAL CHAMBER AWAITS", fire rays) only warns of the boss. M3's **Final Win** joins the two: the victory's words over the warning's fire rays.

- **Copy**: headline **"THE TEMPLE IS YOURS"**, subline **"Every chamber cleared."**, prompt **"PRESS ANY KEY TO PLAY AGAIN"**. The fire rays stay, as [How do the Player, Title and Win screens look in 3D?](05-shell-look.md) decided. They set the Final Win apart from the ten ordinary Wins.
- **Run tally**: the Final Win shows **"N GOLD THIS RUN · M GOLD TOTAL"**. This changes what's shown, not the rules. It needs a run coin counter (fed by the sim's coin-pickup events) that resets when a run starts at the Title. Coins bank on pickup, so coins picked up before a death count. Ordinary Wins show no tally (v2 parity).
- **Beat**: the ordinary Win (the same push-in, the `win` clip and the rays behind Pip) with one change. The Final Win's input lock is about **1 s** instead of 200 ms, so a stray key can't skip the ending. It's a `look.shell` value. Nothing else is added: no deeper push, no second pose, no sparkle burst.
- **Level 10's dressing**: none. It's a generated chamber like the rest (decor, vines and chest as usual), and no config is marked special.
- **Back to the Title**: the same player stays selected (v2 parity). The Title shows nothing about the finished run beyond `Name · N GOLD`, which already includes the run's coins. Nothing new goes into `player-db`.

Glossary: **Win** and **Final Win** added. No ADR: every choice here is cheap to reverse.

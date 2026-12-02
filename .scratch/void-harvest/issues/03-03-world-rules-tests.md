# 03: World rules + unit tests (TDD)

**What to build:** see PLAN.md Task 3 and SPEC.md.

**Blocked by:** 01-scaffold-config-rng.

**Status:** ready-for-agent

- [ ] node --test tests/world.test.mjs passes
- [ ] Rock hit costs a life, sets causeOfDeath; 3rd hit ends the game
- [ ] Core pickup pays 50 x chain, chain resets on hit
- [ ] Near-miss pays +25 x chain once per rock
- [ ] Dash: 0.35s invulnerability, 2.5s cooldown
- [ ] Big rock splits into 2 shards; waves spawn patterns and increment

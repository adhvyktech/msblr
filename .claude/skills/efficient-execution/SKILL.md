---
name: efficient-execution
description: Focused workflow for implementing, debugging and maintaining full-stack applications while reducing unnecessary context loading, repeated investigation and verbose reporting. Use for software engineering tasks.
---

# Efficient Execution

## Goal
Deliver correct, maintainable changes with the least unnecessary repository inspection and model/tool work. Never sacrifice correctness, security or required verification.

## Start
1. Identify the requested outcome and acceptance criteria.
2. For continuing work, inspect `TASK_STATE.md`.
3. Locate likely files using targeted search.
4. Inspect only relevant code and directly connected dependencies.
5. Check existing patterns before inventing a new one.

Do not read every project document by default. Read `ARCHITECTURE.md` only when architecture or cross-cutting behaviour matters.

## Implement
- Choose one sound approach and proceed; revisit it only when evidence invalidates it.
- Make the smallest complete change.
- Reuse existing utilities, components and conventions.
- Avoid unrelated refactors, speculative features and new dependencies.
- Avoid repeated full-file dumps; request focused excerpts.
- Batch independent reads or checks where tools allow.
- Do not create lengthy plans for routine changes.

## Debug
1. Capture the exact error or reproduce the failure.
2. Trace the smallest relevant execution path.
3. Identify root cause, not just the symptom.
4. Apply a focused fix.
5. Run the narrowest useful regression test.
6. Expand tests if shared or high-risk behaviour is affected.

## Delegate only when worthwhile
Use a subagent only for a genuinely independent workstream, such as a separate security review or test-gap review. Do not delegate simple edits, sequential tasks, single-file changes or work requiring shared live state. Delegation has its own context and usage cost.

If delegating, request a compact result:
- conclusion
- confirmed findings with file/line references
- severity/impact
- recommended action
No investigation transcript and no duplicate repository summary.

## Continuity
After a meaningful milestone, update `TASK_STATE.md` with verified progress, changed paths, decisions, checks, blockers and the exact next action. Keep it concise and remove obsolete notes.

Before ending a long session, prepare a handoff that lets a fresh session continue without rereading the whole conversation.

## Finish
Report:
- completed change
- files changed
- checks actually run and results
- remaining risks or blockers

Never claim unrun tests passed. Never hide uncertainty.

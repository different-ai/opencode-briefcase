# Keeping evidence for both parts of a brief

An editor asks for a short brief from two research papers. Each file has a distinct question. If a checkpoint preserves an answerable passage for the first paper and drops all supporting text for the second, a writer may still have to reopen both. [Banerjee et al.](https://aclanthology.org/2026.findings-emnlp.2222/) identify a gap between retrieving any support and getting every piece needed in multi-source tasks. [Attribute or Abstain](https://arxiv.org/abs/2407.07799) separates answer quality from supporting sources. Our earlier [single-paper study](../prose/README.md) found a passage on 226/287 inquiries with paragraph breaks at the default budget. It did not test whether one file crowds out another.

## New data and task

Use [QASPER v0.3](https://huggingface.co/datasets/allenai/qasper), CC BY 4.0, originally collected by [Dasigi et al.](https://aclanthology.org/2021.naacl-main.365/). Use the authors' train split for design, then the authors' dev split for an untouched comparison. Neither shares a paper ID with the test split used in earlier work. We inspected lengths, eligibility counts and disjointness before this experiment. Do not use held-out results to choose a method.

Take papers with 4,096 to 42,000 UTF-8 bytes of whitespace-normalized body paragraphs without labels. Require a question of at most 239 characters ending in a question mark, without any unanswerable annotation, and with at least one 40 to 390 character exact highlight occurring once in those paragraphs. Pick one by stable hash. Sort by hashed paper ID and pair consecutive papers without replacement. Discard a remaining odd paper. Pairing is unrelated to topic. The assignment resembles two checks for a research digest. It does not require causal inference or synthesis of opposing claims. Report no original paper content or question text.

Retain the two research questions and a distribution hold as typed prompts. Name a different file in each question. Test two layouts of the same inputs.

- **Together** — both questions, then both full numbered reads before the checkpoint.
- **In stages** — first question, first read, compaction, second question and read, then another compaction. The entire first file cannot be searched again.

Keep the original body paragraphs with mechanical line wraps at word boundaries. A complete supporting passage can span adjacent numbered lines if every non-whitespace character is present. Require the actual file header from the same tool turn and verify every retained line at its original offset. Keep questions and holds protected. Never insert a highlight, answer or score in the input.

## Interventions

The baseline is [ffdb999](https://github.com/different-ai/opencode-briefcase/tree/ffdb999308d64901f6a18dbac0e0e46f17155ca2). Today all user words can influence every excerpt. Try three narrow alternatives to the final relevance calculation, leaving the first sampling pass, hard protections, budget and rendering unchanged.

1. **Local** — recalculate lexical relevance within each addressed file using just its own question.
2. **Blend** — average the local and original lexical scores, preserving a global signal for shared terms.
3. **Interleave** — local scores with ordering by turn across the addressed files, taking each file's highest ranked row before its next.

Activate only with two or more distinct explicit file questions and matching headings. Preserve original wording. No added model calls, latent facts, cross-session index or use of evaluation labels. Set the variants before examining training outcomes. Run the initial comparison at the default estimate of 2,400. A method qualifies if there are no new fallbacks, no unsupported excerpts, no reduction in the number of questions supported or pairs supported in either layout, and strictly more pairs supported in aggregate. Maximize aggregate pairs, then questions, then fewer estimated tokens, then earlier candidate. If none qualifies, retain baseline. A qualifying method also needs a check on the untouched split and focused regression tests before recommendation. If the held-out combined pair count does not improve, keep the production default unchanged.

## Report

Count **both supported** only with a complete matching highlight in each source. Report one, neither, any, individual question coverage, earlier versus later source, total highlights, time, bytes and estimated tokens. Compare gains, losses and ties by pair. Repeat on the untouched split at 800, 2,400 and 4,800 estimated tokens as a sensitivity check. For a control, omit the filename bindings while retaining the same questions and readings. Expect the same renderings as the baseline. The two layouts share documents and must not be treated as independent replications. This is evidence availability in a core replay. It does not measure answer correctness, actual tool truncation, the quality of a composed brief or future model compliance.

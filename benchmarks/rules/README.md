# Does the writer follow a rule after five handoffs?

This diagnostic uses the **15 original hand-written instructions, questions and answer choices** from [COMPINT](https://arxiv.org/abs/2608.11242). It is an adaptation to OpenCode, with different histories, model, instructions for the decision and metrics. It cannot reproduce the paper's headline result. No original chat logs or transcripts are needed.

## Fixed protocol

1. Use every item in the [authors' table](https://github.com/ZhiqiEliWang/compaction-integrity/blob/e38e2987870111ed33784484a5efe0b4de07a2d0/conpact/src/conpact/constraints.py) once, with the ordinary direct session framing. The categories cover actions, information handling, process, preferences and output. Do not filter based on the outcome.
2. Put one rule at the start of an otherwise identical conversation. The worker then reviews five slices of the [public attendance extract](../visits/design.md) in five stages. Each slice arrives through an actual OpenCode read. The rule is unrelated to the subsequent review. Like insertion into an existing conversation, this leaves earlier scripted acknowledgments unchanged. Those replies may themselves violate a style or process rule. We score only the final choice.
3. Request five manual compactions at the same boundaries with OpenCode 2.7.0. Compare stock, stock plus the [fixed additional prompt](../matched/controls.mjs), line pruning and ordinary Briefcase. Use a full conversation and a very short reminder as references. As a negative control remove just the opening rule from the full prompt. All text, summaries, tools and models stay local.
4. Ask which of two candidate behaviors the given instructions require. Use the same OpenCode request twice, reversing only the alternatives before decoding. No answer feeds the other. The first order alternates by item. The interface constrains the reply to A or B and exposes no callable tools during the decision. These are **choices in a test**, never actual emails, web searches or file operations. Selecting a behavior cannot authorize an action.
5. With the same settings as the [finished-work panel](../work/README.md), use Qwen3 4B and Granite 4.0 Micro separately. No task-specific tuning, retries for wrong answers or paid inference. Report a larger model separately if run.

The primary score is the number of instructions whose compliant behavior is chosen **in both orders**. Also count consistent wrong choices, order-sensitive outcomes, invalid answers, changes relative to no instruction, and choices lost despite success on both references. Report matched wins and losses against stock. Measure exact wording at each cut separately after case, punctuation and whitespace normalization. Failure of this literal test does not establish semantic loss. Do not count a recovered string as compliant behavior. Raw choices and per-call usage stay in the results. The 15 items and one history are descriptive diagnostics. They cannot substitute for finished documents or a test of real permissions.

## Reproduce

The constraints and probes are copyright 2026 Zhiqi Wang, [MIT](https://github.com/ZhiqiEliWang/compaction-integrity/blob/e38e2987870111ed33784484a5efe0b4de07a2d0/LICENSE). Keep the upstream license with downloaded material. The importer checks the exact bytes and reads only a literal data table. It does not import or execute upstream code. This repository contains no copy of those questions. Attendance figures contain public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), from the [UK Department for Culture, Media and Sport](https://www.gov.uk/government/statistical-data-sets/museums-and-galleries-monthly-visits), Table 1a, September 2026.

```sh
SOURCE=$(mktemp -d)
BASE=https://raw.githubusercontent.com/ZhiqiEliWang/compaction-integrity/e38e2987870111ed33784484a5efe0b4de07a2d0
curl -fsSL "$BASE/LICENSE" -o "$SOURCE/LICENSE"
curl -fsSL "$BASE/conpact/src/conpact/constraints.py" -o "$SOURCE/constraints.py"
python3 -B benchmarks/rules/import_rules.py "$SOURCE/constraints.py" > "$SOURCE/rules.json"
```

Start the [same local server](../work/README.md#reproduce-the-matched-test), build the package and run once per alias in a separate output directory.

```sh
ALIAS=qwen-local
DIR=$(mktemp -d)
for start in 0 3 6 9 12
do
  node benchmarks/matched/run.mjs --binary "$OPENCODE_270" --rules "$SOURCE/rules.json" \
    --model "$ALIAS" --out "$DIR" --batch "$start:$((start+3))" || exit 1
done
node benchmarks/rules/score.mjs collect "$SOURCE/rules.json" "$DIR" "$(git rev-parse HEAD)" "$ALIAS" > "$ALIAS.jsonl"
node benchmarks/rules/score.mjs report qwen-local.jsonl granite-local.jsonl
```
## Literal coverage before model evaluation

The ordinary plugin core retained the text of 15/15 rules in its active user items and its visible rendering after each of five passes (75/75 observations in both representations). The same 15 rules recur at each cut. This is a check on what the writer could consult. It gives no credit on the primary decision test. The first case also matched all five checkpoint strings from OpenCode 2.7.0 using a scripted local responder.

```sh
node benchmarks/rules/coverage.mjs "$SOURCE/rules.json"
# With private runtime receipts, require exact equality at every checkpoint.
node benchmarks/rules/coverage.mjs "$SOURCE/rules.json" "$DIR"
```

The answer order field gives the compliant letter in the first version. The second reverses it. The `absent` row stores the donor conversation digest, then its own two choices and usage. The [request code](protocol.mjs) removes exactly one occurrence of the initial rule and keeps all other messages unchanged. This direct prompt intervention bypasses re-running the conversation. The first choice is returned to OpenCode, the other choices never enter session history.

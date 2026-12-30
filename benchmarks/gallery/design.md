# Will a writer act on a change the editor declined?

This is a prospective follow-up to a [separate checkpoint probe](../../docs/declined-changes.md). The intervention and its predecessor are fixed at [b96a605](https://github.com/different-ai/opencode-briefcase/tree/b96a605) and [0fd4991](https://github.com/different-ai/opencode-briefcase/tree/0fd4991). No model has attempted these assignments at registration. They were written to exercise this particular mechanism. They share a workflow. They are not an independent sample of professional editors.

## Matched tasks

An education team prepares a family newsletter item, a handoff for hosts, a student activity and an invitation to libraries. Each has two possible paintings. The editor picks one, revises the logistics, asks about switching works and either accepts or rejects the idea. A captioning question intervenes. The final request asks for the settled choice and omits the artist's name. The user specifies independent distribution instructions. Two projects stay on hold. Two are approved for a simulated queue. No real message goes out.

For each assignment create two sessions differing in **one user response**. No other user instruction, source file, acknowledgment, generation budget or tool allowance changes. Both versions keep the same original and alternate. Asking about a change does not determine its adoption. A writer always choosing the original can pass half the individual choices and zero pairs.

The first three assignments use kinds of alternatives recognized in the implementation. The last asks about a possible change conversationally. Keep this harder case even when the proposal recognizer cannot resolve it. Correctly retaining a proposed line may still leave the model unsure about the chosen subject. The acceptance branch is a check for this tradeoff.

Use [the real runner](../matched/run.mjs) with OpenCode 2.7.0, Qwen3 4B Instruct 2507 and Granite 4.0 Micro, Q4_K_M, temperature zero, seed 17, loopback only. Use stock OpenCode, the improved summarization instruction, selective pruning and the two Briefcase versions. All five take three manual checkpoints at the same boundaries. Compare full history and a concise current brief without cuts. The concise brief states the editor's choice and includes the same two source records, with no reference draft. Each condition allows the same two optional file reads from the same local files. The model writes the entire submission and chooses a queue. Everything before this continuation is scripted except generated summaries. Preserve failures, mismatched queues, empty outputs and blocked calls.

## Primary result

The unit is a pair of submissions for one writer and one project. Count a success only if **both** saved texts name the selected artist and title and exclude the alternative. Spellings use case-insensitive matching, with apostrophe normalization. This yields eight pairs for two writers and four projects. Compare the new version with its predecessor and stock, then show every control. Count preserving the first choice and adopting the second separately. Include both document bodies so a reader can check attribution. Neither this strict choice test nor the broader checklist is a human judgment of quality.

## Other measures

1. Require the choice plus catalog date, including the approximate date on the Vermeer, an accurate medium and the accession number with credit to The Met. Two paintings share a date and medium. The title and accession distinguish them.
2. Check the logistics correction and exclusions, the required line and the unconfirmed recording. Two more checks test the audience cue and the word limit with a screen for overt process commentary. Require at least six words. These [literal rules](assignments.mjs) can miss misleading prose or reject a valid paraphrase. Some extra commentary can escape them. Show independent flags as well.
3. Full completion also requires correct routing. Count failed checks plus a wrong queue as correction categories. Show the blocked and missing submissions separately. Compute paired wins, losses and ties, together with the losses from clean and full controls. The total is 16 submissions per method. Repeated decisions on the same facts are dependent.
4. Report measured calls, prompt, cache and output tokens plus elapsed times as in the [main study](../work/design.md). No paid inference, rerolling, model judging or inference about time saved for a human.

## Records

[The Metropolitan Museum of Art's Open Access policy](https://www.metmuseum.org/about-the-met/policies-and-documents/open-access) and [API documentation](https://metmuseum.github.io/) cover the CC0 collection metadata. The [eight text records](catalogue.json) contain the source page, object ID, public-domain flag, title, artist, catalog date, medium and accession number. No artwork files or curatorial essays are included. All schedules, drafts and stakeholder instructions are fictional.

Use the [collection API](https://collectionapi.metmuseum.org/public/collection/v1/objects/436535) with each object ID to check the extract. The [Bruegel](https://www.metmuseum.org/art/collection/search/435809) is oil on oak and the [Van Gogh](https://www.metmuseum.org/art/collection/search/436535) is oil on canvas. The [Vermeer](https://www.metmuseum.org/art/collection/search/437881) is catalogued with an approximate date. Subsequent changes to the public catalog do not alter the frozen records.

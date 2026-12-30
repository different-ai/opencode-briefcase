# Keep the inputs to a formula

A reviewer wants to know which figures to check when a workbook changes. Ask about the specific formula **before the worksheet leaves the conversation**. Name the file and the cell in the same sentence. Keep the address, expression and referenced cells together in a single read.

For example, save this UTF-8 text as `costs.txt` with one tab between the two fields on each line.

```text
Cell	Content
A1	Product
B1	Units
C1	Unit price
D1	Cost
A2	CR-4
B2	7
C2	2.5
D2	=B2*$C$2
```

In OpenCode with Briefcase installed, try this request.

> Read costs.txt. Check the formula in D2 in costs.txt and trace both inputs. Keep the original cell references and values for the reviewer. Do not edit or release the workbook.

After compaction, look for `D2`, `B2` and `C2` from the same read. The product does not execute the calculation. In this example `C2` may display as `2.50` in a spreadsheet even though the stored number is `2.5`. To check a formatted display, also provide the relevant formatted excerpt and units.

## Use your own sheet

The package works with plain text from the existing file tool. It does not open an Excel file by itself. The optional [local example](../examples/worksheet.py) in a source checkout converts one selected range from a trusted XLSX to this format. If you already have an address and content export, skip this step.

```sh
python3 -m venv .research/worksheet-env
.research/worksheet-env/bin/python -m pip install openpyxl==3.1.5
.research/worksheet-env/bin/python examples/worksheet.py \
  /path/to/costs.xlsx 'Current costs' A1:D12 /path/to/project/costs.txt
```

Choose a new file name in a workspace permitted for the task. The example creates a separate local copy. Inspect it before asking an agent to read it. Remove the copy when you no longer need it. The ordinary OpenCode session and provider policies apply to anything you give the agent.

The example loads the workbook into memory and reads the selected range only for export. It rejects hidden sheets, explicitly hidden rows or columns in the selection, some ambiguous cell types, multiline cells, more than 1,024 cells and outputs over 32,000 bytes. It never overwrites an existing file or saves changes to the workbook. It uses openpyxl's values and formulas. It does not preserve display formatting, styles, controls or calculation caches. Keep the source workbook for review. Use plain text to read the output, since importing formulas into spreadsheet software could execute them.

## What survives

The rule recognizes one requested A1 address, one named source and a simple two-column address list with the first row `Cell` and `Content`. Ordinary reads must include that row. It can increase the rank of the expression and up to twelve direct inputs from the same read, including simple ranges and absolute references. It does not scan the filesystem. It cannot recover cells beyond a clipped read. An earlier export with a different range can remain visible, so check the source edition. An empty or absent input is never proof of zero.

External sheets, links, named ranges, indirect references, ambiguous addresses, missing cells, large ranges and unrecognized functions may receive no extra priority. A low budget can still omit an input. Reopen the current range if the evidence is missing or disputed.

Read the [first workbook comparison](../benchmarks/precedents/README.md) and [independent follow-up](../benchmarks/precedents/guards.md) for the measured limits. Both studies checked the contents of the checkpoint. See the [editorial workflow](../benchmarks/tracing/design.md) for a separate writing test.

# Security and privacy

[Report a vulnerability privately on GitHub](https://github.com/different-ai/opencode-briefcase/security/advisories/new). Include affected versions, impact, a synthetic reproduction and any proposed mitigation. Keep credentials, private documents, raw logs and real session histories out of reports and public issues.

Briefcase runs inside the OpenCode server with that server's access. It adds no tool or network endpoint. It stores a prompt fingerprint in message metadata and selected evidence, user text, provenance and counts on completed compactions. Anyone with access to the session may see these. OpenCode can persist, fork, export and send visible checkpoint content to its configured model. Existing retention and workspace policies still matter.

- Do not paste secrets into a session. The plugin is not a secret scanner. It avoids reasoning parts and unrecognized provider metadata, and defers on visible prompt mismatches. OpenCode's flattened recent history can include tool arguments and excerpts.
- Treat source documents and tool output as untrusted. Quoting and role checks reduce confusion but cannot detect every pasted instruction. Keep action permissions and review in the host.
- A checksum detects accidental modification. It cannot authenticate imported data or defend against another plugin running inside the same process.
- Diagnostic counters contain no excerpts. A checkpoint's state does. Share only counts when reporting performance.
- Removing the plugin stops future capture. Use the host's deletion controls to remove existing sessions and copies. There is no plugin-owned disk store.
- The optional model benchmark sends synthetic data to an endpoint you select. It is separate from the installed plugin and default tests.

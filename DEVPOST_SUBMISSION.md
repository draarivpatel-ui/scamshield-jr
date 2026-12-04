# ScamShield Jr Devpost submission

- **Live demo** [https://aariv.xyz/scamshield-jr/](https://aariv.xyz/scamshield-jr/)
- **Demo video** [video/demo.mp4](video/demo.mp4)
- **Source code** [github.com/draarivpatel-ui/scamshield-jr](https://github.com/draarivpatel-ui/scamshield-jr)

## Inspiration

A student is often the person an older relative calls when a message feels urgent or strange. The hard moment is not only spotting a scam. It is explaining why a message should not be trusted while the message is demanding speed, secrecy or money.

ScamShield Jr was designed for that kitchen-table moment. It gives the student concrete evidence to point to, then moves the family toward a safer habit of pausing and verifying through a trusted route.

## What it does

ScamShield Jr analyzes a pasted synthetic SMS, email or direct message entirely offline. It checks eight manipulation patterns, including urgency pressure, gift card or crypto payment instructions, sender-domain mismatch, lookalike domain characters, reply-to divergence, risky attachments, credential requests and family emergency scripts.

Each positive finding highlights the exact characters that matched, names the field where the evidence appeared and explains the tactic in plain language. The interface also gives the student a short script they can read aloud with the family member. It never declares a message safe. Every result keeps residual risk visible and names the live-link and live-sender checks the offline prototype cannot make.

Drill mode includes six authored synthetic messages. Three are scam patterns and three are legitimate but suspicious, so the student practices judgment rather than learning to fear every unusual message.

## How we built it

The prototype is static HTML, CSS and JavaScript with no runtime dependencies, API keys, analytics or network calls. The detector engine is shared between the browser and Node tests. It uses deterministic regular expressions, domain normalization, lookalike-character mapping, attachment extension rules and drill grading logic.

The Node suite contains 41 tests with 147 deterministic assertion statements. Browser scripts capture real screenshots and exercise the analyzer and drill flows in headless Chrome. The narrated demo video was recorded from the local application.

## Challenges

The main challenge was avoiding false certainty. A keyword score can look authoritative even when the tool cannot inspect the real link or prove who controls the sender account. The design therefore treats the result as evidence for a family conversation, not as a final verdict.

Domain analysis also required care. A legitimate subdomain, a lookalike root and a reply-to address on another domain family can differ by only a few characters. Those positive, negative and boundary cases are covered directly in the tests.

## Accomplishments

- Built a fully offline prototype that produces inspectable evidence rather than a bare warning.
- Highlighted exact matched spans with field names and character offsets.
- Added drill grading for correct marks, missed tactics, false alarms and category judgment.
- Kept residual risk and the prototype's two unchecked verification steps visible in every analysis.
- Verified the rule engine with deterministic Node tests and captured the demo assets from the real interface.

## What we learned

A family safety tool is more useful when it teaches judgment than when it pretends to replace judgment. The most important interface decision was not the score. It was the combination of visible evidence, plain-language explanation and a next step the family can trust.

## What's next

Useful next steps are printed practice sheets, multilingual explanations, broader domain fixtures and a guided verification checklist. Any online version would need careful privacy design because pasted messages can contain sensitive personal information.

## Built with

HTML, CSS, JavaScript, Node.js, the Node test runner, headless Chrome and ffmpeg.

## AI disclosure

AI assistance was used to draft, implement, test and document this prototype. The running product uses deterministic rules rather than an AI model. Aariv Patel reviewed and directed the project requirements and submission materials.

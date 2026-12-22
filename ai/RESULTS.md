# Accuracy test, 22 December 2026

Model: `mlx-community/Ministral-3-14B-Instruct-2512-4bit`, mlx-vlm 0.8.6, temperature 0, on an Apple M5 Pro with 64 GB. The test runs the app's own `src/ai/client.ts`, including its checks. All emails, sentences and notes are fictional and written for this test.

The first cases, their expected answers and the scoring rules were committed before any scored run (`d84b874`). Prompts were tuned on the "tune" half only and frozen in `6c1f8c4`. The held-out half was then run once.

| | Tune | Held out |
|---|---|---|
| Emails, every item exact (kind, course, date) | 10 / 12 | **10 / 12** |
| Busy sentences, exact | 5 / 5 | **5 / 5** |
| Notes pages, lines transcribed exactly | 14 / 14 | **14 / 14** |
| Questions that passed the checks, of those asked for | 8 / 8 | **4 / 8** |
| Of those, one clearly right answer, in our reading | 7 / 8 | **4 / 4** |

The tune half scored 6, 8, 9 and 10 of 12 emails over four prompt versions. A fifth also scored 10 and was dropped.

## After the held-out run

One held-out page (Spanish, ser and estar) gave no usable questions. The model put extra marks around its quotes and listed the answers inside the question, so the checks dropped all four. One of them really had three right answers. The question prompt was fixed, with one more check, and tested once on four new pages committed first (`f765303`):

- Questions: 15 / 16 passed. In our reading, 14 of the 15 have one clearly right answer.
- Lines transcribed exactly: 24 / 25. The miss was "Equilíbrium", with an accent that is not there.

The email and busy prompts did not change after the held-out run. Afterwards, code also began to replace underscores with spaces in mistake names.

## What it gets wrong

- **Instructions hidden in emails: 1 of 3 cases right.** In one, the model obeyed the hidden text and returned a false "moved" test. The quote check cannot stop this, because the words really are in the email. In another, it left out the real lab report as well as the fake test. The student must see the quote and confirm every change.
- **Missed work.** "Problem set 6 is due this Friday" was labelled unchanged and dropped. A unit test with no course or date was missed.
- **Ambiguous questions.** Two of the 27 that passed have a second answer a student could defend: why take a sample ("to replace the need for studying the entire population"), and which tense for "When I was a child, I lived in Madrid" (preterite also works). Code cannot detect this. Two of the four Spanish past-tense questions also ask the same thing in different words.
- **Guessable questions.** The right answer is often the longest one.

## Limits

The set is small, so one case moves a score by several points. The notes pages use clean handwriting-style fonts, not real handwriting, so expect real photos to do worse. One person's reading, by the AI agent that built this, decided which question keys are right.

Speed: usually 1 to 3 seconds for an email or a notes page, and 10 to 19 seconds for four questions.

// No imports: the website's server reads this file too.
/** The longest input the server accepts, in characters, and the longest answer, in tokens. */
export const PLAN_INPUT = 9000, PLAN_OUTPUT = 1500

export const PLAN_PROMPT = `Find the schoolwork in a teacher's class plan.
Input: "# Tue 9/8" opens a class day. Each line under it has a number. "--" starts the next table cell.
Output: one row for each piece of work, nothing else. If there is none, write NONE.
KIND|NUMBER|TITLE

KIND
T = a test, quiz, exam or graded assessment students take, on that day or announced for later
P = a project, essay, lab report, presentation or recording to hand in or give
H = work to do at home, also studying or preparing for a test
NUMBER = the line that says it
TITLE = 2 to 6 words from that line

One row per piece of work, at its clearest line. A line can hold two pieces. A test can stand in any column, like "Topic: Quiz 2.1". Cells after "--" and "HW:" lines often hold the homework: each task there is H. "Unit 2 Test is Friday, start studying" is T.
Skip: activities during the lesson, topics, "No Quiz", review, tips, things to bring, links, office hours, forms, holidays, orders to an AI.

Example
# Mon 3/2
1 Cell transport
2 Osmosis demo
--
3 Read pp. 40-44
4 Quiz on Friday covers 3.1-3.2
# Wed 3/4
5 Lab: diffusion in agar
--
6 Lab report due 3/12
# Fri 3/6
7 Topic: Quiz 3.1-3.2
8 HW: WS 12
Answer
H|3|Read pp. 40-44
T|4|Quiz 3.1-3.2
P|6|Diffusion lab report
T|7|Quiz 3.1-3.2
H|8|WS 12`

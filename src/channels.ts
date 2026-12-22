import type { Course } from './data'

/** [name, YouTube handle, what it is good for]. Best first. Each page was opened on 2026-12-22 and showed videos for that course.
    Biology, Calculus, Chemistry, Economics, Physics C and Statistics are Ryan's own picks, his starting teacher first. */
type Channel = readonly [name: string, handle: string, good: string]
const clifford = (good: string): Channel => ['Jacob Clifford (ACDC Econ)', 'JacobAClifford', good]
const heimler = (good: string): Channel => ["Heimler's History", 'heimlershistory', good]
const tsao: Channel = ['Allen Tsao The STEM Coach', 'AllenTsaoSTEMCoach', 'Lessons and free-response practice']
const algebros: Channel = ['The Algebros', 'TheAlgebros', 'A lesson for every topic']
const porinchak = (good: string): Channel => ['Michael Porinchak', 'mporinchak', good]
const richey: Channel = ['Tom Richey', 'tomrichey', 'Live exam review']
const sinn: Channel = ['Mr. Sinn', 'MrSinn', 'Unit reviews and exam prep']
const calculus: Channel[] = [['Tony Record', 'TonyRecord', 'Guided practice, topic by topic'], ['Professor Leonard', 'ProfessorLeonard', 'Full lectures for deeper understanding'], ['turksvids', 'turksvids', 'Problem solving and free-response solutions']]
const economics: Channel[] = [clifford('Fast explanations and graphs'), ['Khan Academy', 'khanacademy', 'The basics'], ['ReviewEcon', 'ReviewEcon', 'Graph practice and exam prep']]
const flipping: Channel = ['Flipping Physics', 'FlippingPhysics', 'Demonstrations and intuition']
const lasse: Channel = ['LasseViren1', 'lasseviren1', 'Short calculus-based lectures']
const showboat: Channel = ['We Are Showboat', 'WeAreShowboat', 'Full exam reviews']
const capstone: Channel = ['AP Capstone Corner', 'APCapstoneCorner', 'Papers, methods and the exam']

export const channels: Record<string, readonly Channel[]> = {
  '2-D Art and Design': [],
  '3-D Art and Design': [],
  'African American Studies': [["A Griot's History Channel", 'agriotshistory', 'Unit lessons and sources']],
  'Art History': [['Denise Laurin', 'Deniselaurin', 'One artwork at a time, Units 1 and 2 so far']],
  Biology: [['sciencemusicvideos (Mr. W)', 'sciencemusicvideos', 'Detailed lessons and review'], ['Amoeba Sisters', 'AmoebaSisters', 'Animated explanations of hard ideas'], ['AP Bio Penguins Insta-Review', 'apbiopenguinsinstareview', 'Revision and exam prep']],
  'Business with Personal Finance': [clifford('Topic-by-topic lessons')],
  'Calculus AB': calculus,
  'Calculus BC': calculus,
  Chemistry: [['Jeremy Krug', 'JeremyKrug', 'Lessons and unit reviews'], ['The Organic Chemistry Tutor', 'TheOrganicChemistryTutor', 'Calculations and worked examples'], ['Abigail Giordano', 'GiordanoAPChemistry', 'Lessons and free-response walkthroughs']],
  'Chinese Language and Culture': [],
  'Comparative Government and Politics': [["Mr. J's Comp Gov", 'CompGovMrJ', 'Topic lessons, Units 1 and 2 so far'], ['The AP Guy Tim', 'TimtheAPguy', 'Country overviews']],
  'Computer Science A': [['Tim Gallagher Computer Science', 'TimGallagherComputerScience', 'Lessons for the new units'], ['AP CS Exam Prep', 'APCSExamPrep', 'Free-response walkthroughs']],
  'Computer Science Principles': [["Dr. D's TutorTime", 'Dr.D.TutorTime', 'Big Idea overviews'], ['CyberTeaches', 'CyberTeaches', 'Short topic lessons']],
  Cybersecurity: [['AP CS Exam Prep', 'APCSExamPrep', 'Topic lessons'], ['CyberTeaches', 'CyberTeaches', 'Lessons and labs']],
  Drawing: [],
  'English Language and Composition': [['Coach Hall Writes', 'CoachHallWrites', 'Essay writing'], ['Garden of English', 'GardenofEnglish', 'Essays and multiple choice']],
  'English Literature and Composition': [['Garden of English', 'GardenofEnglish', 'Theses and paragraphs']],
  'Environmental Science': [['Jordan Dischinger-Smedes', 'Mr.Smedes', 'Unit and exam review']],
  'European History': [heimler('Unit reviews and essays'), richey],
  'French Language and Culture': [['AP French with Anissa', 'apfrenchwithanissa', 'The new exam and listening']],
  'German Language and Culture': [],
  'Human Geography': [sinn, heimler('Quick unit reviews')],
  'Italian Language and Culture': [],
  'Japanese Language and Culture': [['Elena Yoo', 'realyoosensei', 'The new exam and practice']],
  Latin: [['Eric Adams', 'ericadams7312', 'Required passages'], ['latintutorial', 'latintutorial', 'Grammar and vocabulary']],
  Macroeconomics: economics,
  Microeconomics: economics,
  'Music Theory': [['Jocelyn Neal', 'jocelynnealmusic', 'Dictation, sight-singing and part-writing'], ["Dr. Fromm's Music Lab", 'DrFrommsMusicLab', 'Ear training and chords']],
  'Physics 1': [['Flipping Physics', 'FlippingPhysics', 'Unit reviews'], tsao],
  'Physics 2': [tsao],
  'Physics C: Electricity and Magnetism': [lasse, flipping, showboat],
  'Physics C: Mechanics': [flipping, lasse, showboat],
  Precalculus: [algebros, ['turksvids', 'turksvids', 'Free-response solutions'], porinchak('Unit summaries')],
  Psychology: [sinn, ['Maximum Insight', 'maximuminsight1', 'Full unit reviews']],
  Research: [capstone],
  Seminar: [capstone, ['Coach Hall Writes', 'CoachHallWrites', 'End-of-course exam tips']],
  'Spanish Language and Culture': [['Diego Ojeda', 'DiegoOjedaEDU', 'The new exam and essays']],
  'Spanish Literature and Culture': [['Learning Spanish with Dr. L.', 'LearningSpanishwithDrL', 'Required works']],
  Statistics: [porinchak('Full course and walkthroughs'), ['PrepWorks Education', 'PrepworksEducation', 'Full exam reviews'], ['Skew The Script', 'SkewTheScript', 'Intuition from real-world topics']],
  'United States Government and Politics': [heimler('Unit reviews'), ['Carey LaManna', 'CareyLaManna', 'Documents and court cases']],
  'United States History': [heimler('Unit reviews and essays'), richey],
  'World History: Modern': [heimler('Unit reviews and essays')],
}

/** The AP classes among a student's courses; "AP Economics" does not say which one, so both show. */
export const apsOf: Partial<Record<Course, string[]>> = { stats: ['Statistics'], chem: ['Chemistry'], calc: ['Precalculus'], econ: ['Macroeconomics', 'Microeconomics'] }

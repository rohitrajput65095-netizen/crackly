export interface NcertChapter {
  number: number;
  title: string;
  book?: string;
  hasFormulas?: boolean;
  hasDiagrams?: boolean;
}

export function normalizeNcertSubject(raw: string | null | undefined): string {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s || s === "general") return "general";
  if (/^(math|maths|mathematics)$/.test(s)) return "mathematics";
  if (/^(sci|science)$/.test(s)) return "science";
  if (/^(phy|physics)$/.test(s)) return "physics";
  if (/^(chem|chemistry)$/.test(s)) return "chemistry";
  if (/^(bio|biology)$/.test(s)) return "biology";
  if (/^(cs|computer|computer science|ip)$/.test(s)) return "computer science";
  if (/^(sst|social|social science|social studies)$/.test(s))
    return "social science";
  if (/^(eco|economics)$/.test(s)) return "economics";
  if (/^(acc|accounts|accountancy)$/.test(s)) return "accountancy";
  if (/^(bst|business|business studies)$/.test(s)) return "business studies";
  if (/^(evs|environmental studies|the world around us)$/.test(s)) return "evs";
  if (/^(eng|english)$/.test(s)) return "english";
  if (/^(hin|hindi)$/.test(s)) return "hindi";
  return s;
}

const ch = (
  number: number,
  title: string,
  opts?: { book?: string; hasFormulas?: boolean; hasDiagrams?: boolean }
): NcertChapter => ({
  number,
  title,
  ...opts,
});

/**
 * Latest Rationalised NCERT Textbook Chapter Index (Classes 1–12)
 */
const NCERT_DB: Record<number, Record<string, NcertChapter[]>> = {
  // ======================== CLASS 12 ========================
  12: {
    mathematics: [
      ch(1, "Relations and Functions", { book: "Part I", hasFormulas: true }),
      ch(2, "Inverse Trigonometric Functions", { book: "Part I", hasFormulas: true }),
      ch(3, "Matrices", { book: "Part I", hasFormulas: true }),
      ch(4, "Determinants", { book: "Part I", hasFormulas: true }),
      ch(5, "Continuity and Differentiability", { book: "Part I", hasFormulas: true }),
      ch(6, "Application of Derivatives", { book: "Part I", hasFormulas: true }),
      ch(7, "Integrals", { book: "Part II", hasFormulas: true }),
      ch(8, "Application of Integrals", { book: "Part II", hasFormulas: true }),
      ch(9, "Differential Equations", { book: "Part II", hasFormulas: true }),
      ch(10, "Vector Algebra", { book: "Part II", hasFormulas: true }),
      ch(11, "Three Dimensional Geometry", { book: "Part II", hasFormulas: true }),
      ch(12, "Linear Programming", { book: "Part II", hasFormulas: true }),
      ch(13, "Probability", { book: "Part II", hasFormulas: true }),
    ],
    physics: [
      ch(1, "Electric Charges and Fields", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(2, "Electrostatic Potential and Capacitance", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(3, "Current Electricity", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(4, "Moving Charges and Magnetism", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(5, "Magnetism and Matter", { book: "Part I", hasFormulas: true }),
      ch(6, "Electromagnetic Induction", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(7, "Alternating Current", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(8, "Electromagnetic Waves", { book: "Part I", hasFormulas: true }),
      ch(9, "Ray Optics and Optical Instruments", { book: "Part II", hasFormulas: true, hasDiagrams: true }),
      ch(10, "Wave Optics", { book: "Part II", hasFormulas: true, hasDiagrams: true }),
      ch(11, "Dual Nature of Radiation and Matter", { book: "Part II", hasFormulas: true }),
      ch(12, "Atoms", { book: "Part II", hasFormulas: true, hasDiagrams: true }),
      ch(13, "Nuclei", { book: "Part II", hasFormulas: true }),
      ch(14, "Semiconductor Electronics: Materials, Devices and Simple Circuits", { book: "Part II", hasDiagrams: true }),
    ],
    chemistry: [
      ch(1, "Solutions", { book: "Part I", hasFormulas: true }),
      ch(2, "Electrochemistry", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(3, "Chemical Kinetics", { book: "Part I", hasFormulas: true }),
      ch(4, "The d- and f-Block Elements", { book: "Part I" }),
      ch(5, "Coordination Compounds", { book: "Part I" }),
      ch(6, "Haloalkanes and Haloarenes", { book: "Part II", hasFormulas: true }),
      ch(7, "Alcohols, Phenols and Ethers", { book: "Part II", hasFormulas: true }),
      ch(8, "Aldehydes, Ketones and Carboxylic Acids", { book: "Part II", hasFormulas: true }),
      ch(9, "Amines", { book: "Part II", hasFormulas: true }),
      ch(10, "Biomolecules", { book: "Part II" }),
    ],
    biology: [
      ch(1, "Sexual Reproduction in Flowering Plants", { hasDiagrams: true }),
      ch(2, "Human Reproduction", { hasDiagrams: true }),
      ch(3, "Reproductive Health" ),
      ch(4, "Principles of Inheritance and Variation", { hasDiagrams: true }),
      ch(5, "Molecular Basis of Inheritance", { hasDiagrams: true }),
      ch(6, "Evolution" ),
      ch(7, "Human Health and Disease", { hasDiagrams: true }),
      ch(8, "Microbes in Human Welfare" ),
      ch(9, "Biotechnology: Principles and Processes", { hasDiagrams: true }),
      ch(10, "Biotechnology and its Applications" ),
      ch(11, "Organisms and Populations" ),
      ch(12, "Ecosystem" ),
      ch(13, "Biodiversity and Conservation" ),
    ],
    "computer science": [
      ch(1, "Exception Handling in Python"),
      ch(2, "File Handling in Python"),
      ch(3, "Stack"),
      ch(4, "Queue"),
      ch(5, "Sorting"),
      ch(6, "Searching"),
      ch(7, "Understanding Data"),
      ch(8, "Database Concepts"),
      ch(9, "Structured Query Language (SQL)"),
      ch(10, "Computer Networks"),
      ch(11, "Data Communication"),
      ch(12, "Security Aspects"),
      ch(13, "Project Based Learning"),
    ],
    economics: [
      ch(1, "Introduction to Macroeconomics", { book: "Macroeconomics" }),
      ch(2, "National Income Accounting", { book: "Macroeconomics", hasFormulas: true }),
      ch(3, "Money and Banking", { book: "Macroeconomics" }),
      ch(4, "Determination of Income and Employment", { book: "Macroeconomics", hasFormulas: true }),
      ch(5, "Government Budget and the Economy", { book: "Macroeconomics" }),
      ch(6, "Open Economy Macroeconomics", { book: "Macroeconomics" }),
      ch(7, "Indian Economy on the Eve of Independence", { book: "Indian Economic Development" }),
      ch(8, "Indian Economy 1950–1990", { book: "Indian Economic Development" }),
      ch(9, "Liberalisation, Privatisation and Globalisation: An Appraisal", { book: "Indian Economic Development" }),
      ch(10, "Human Capital Formation in India", { book: "Indian Economic Development" }),
      ch(11, "Rural Development", { book: "Indian Economic Development" }),
      ch(12, "Employment: Growth, Informalisation and Other Issues", { book: "Indian Economic Development" }),
      ch(13, "Environment and Sustainable Development", { book: "Indian Economic Development" }),
      ch(14, "Comparative Development Experiences of India and its Neighbours", { book: "Indian Economic Development" }),
    ],
    accountancy: [
      ch(1, "Accounting for Partnership: Basic Concepts", { book: "Part I", hasFormulas: true }),
      ch(2, "Reconstitution of a Partnership Firm – Admission of a Partner", { book: "Part I", hasFormulas: true }),
      ch(3, "Reconstitution of a Partnership Firm – Retirement/Death of a Partner", { book: "Part I", hasFormulas: true }),
      ch(4, "Dissolution of Partnership Firm", { book: "Part I" }),
      ch(5, "Accounting for Share Capital", { book: "Part II" }),
      ch(6, "Issue and Redemption of Debentures", { book: "Part II" }),
      ch(7, "Financial Statements of a Company", { book: "Part II" }),
      ch(8, "Accounting Ratios", { book: "Part II", hasFormulas: true }),
      ch(9, "Cash Flow Statement", { book: "Part II", hasFormulas: true }),
    ],
    "business studies": [
      ch(1, "Nature and Significance of Management", { book: "Part I" }),
      ch(2, "Principles of Management", { book: "Part I" }),
      ch(3, "Business Environment", { book: "Part I" }),
      ch(4, "Planning", { book: "Part I" }),
      ch(5, "Organising", { book: "Part I" }),
      ch(6, "Staffing", { book: "Part I" }),
      ch(7, "Directing", { book: "Part I" }),
      ch(8, "Controlling", { book: "Part I" }),
      ch(9, "Financial Management", { book: "Part II" }),
      ch(10, "Marketing", { book: "Part II" }),
      ch(11, "Consumer Protection", { book: "Part II" }),
    ],
  },

  // ======================== CLASS 11 ========================
  11: {
    mathematics: [
      ch(1, "Sets", { hasFormulas: true }),
      ch(2, "Relations and Functions", { hasFormulas: true }),
      ch(3, "Trigonometric Functions", { hasFormulas: true }),
      ch(4, "Complex Numbers and Quadratic Equations", { hasFormulas: true }),
      ch(5, "Linear Inequalities", { hasFormulas: true }),
      ch(6, "Permutations and Combinations", { hasFormulas: true }),
      ch(7, "Binomial Theorem", { hasFormulas: true }),
      ch(8, "Sequences and Series", { hasFormulas: true }),
      ch(9, "Straight Lines", { hasFormulas: true }),
      ch(10, "Conic Sections", { hasFormulas: true }),
      ch(11, "Introduction to Three Dimensional Geometry", { hasFormulas: true }),
      ch(12, "Limits and Derivatives", { hasFormulas: true }),
      ch(13, "Statistics", { hasFormulas: true }),
      ch(14, "Probability", { hasFormulas: true }),
    ],
    physics: [
      ch(1, "Units and Measurements", { book: "Part I", hasFormulas: true }),
      ch(2, "Motion in a Straight Line", { book: "Part I", hasFormulas: true }),
      ch(3, "Motion in a Plane", { book: "Part I", hasFormulas: true }),
      ch(4, "Laws of Motion", { book: "Part I", hasFormulas: true }),
      ch(5, "Work, Energy and Power", { book: "Part I", hasFormulas: true }),
      ch(6, "System of Particles and Rotational Motion", { book: "Part I", hasFormulas: true }),
      ch(7, "Gravitation", { book: "Part I", hasFormulas: true }),
      ch(8, "Mechanical Properties of Solids", { book: "Part II", hasFormulas: true }),
      ch(9, "Mechanical Properties of Fluids", { book: "Part II", hasFormulas: true }),
      ch(10, "Thermal Properties of Matter", { book: "Part II", hasFormulas: true }),
      ch(11, "Thermodynamics", { book: "Part II", hasFormulas: true }),
      ch(12, "Kinetic Theory", { book: "Part II", hasFormulas: true }),
      ch(13, "Oscillations", { book: "Part II", hasFormulas: true }),
      ch(14, "Waves", { book: "Part II", hasFormulas: true }),
    ],
    chemistry: [
      ch(1, "Some Basic Concepts of Chemistry", { book: "Part I", hasFormulas: true }),
      ch(2, "Structure of Atom", { book: "Part I", hasFormulas: true, hasDiagrams: true }),
      ch(3, "Classification of Elements and Periodicity in Properties", { book: "Part I" }),
      ch(4, "Chemical Bonding and Molecular Structure", { book: "Part I", hasDiagrams: true }),
      ch(5, "Thermodynamics", { book: "Part I", hasFormulas: true }),
      ch(6, "Equilibrium", { book: "Part I", hasFormulas: true }),
      ch(7, "Redox Reactions", { book: "Part II" }),
      ch(8, "Organic Chemistry: Some Basic Principles and Techniques", { book: "Part II" }),
      ch(9, "Hydrocarbons", { book: "Part II", hasFormulas: true }),
    ],
    biology: [
      ch(1, "The Living World"),
      ch(2, "Biological Classification"),
      ch(3, "Plant Kingdom"),
      ch(4, "Animal Kingdom"),
      ch(5, "Morphology of Flowering Plants", { hasDiagrams: true }),
      ch(6, "Anatomy of Flowering Plants", { hasDiagrams: true }),
      ch(7, "Structural Organisation in Animals", { hasDiagrams: true }),
      ch(8, "Cell: The Unit of Life", { hasDiagrams: true }),
      ch(9, "Biomolecules"),
      ch(10, "Cell Cycle and Cell Division", { hasDiagrams: true }),
      ch(11, "Photosynthesis in Higher Plants", { hasDiagrams: true }),
      ch(12, "Respiration in Plants"),
      ch(13, "Plant Growth and Development"),
      ch(14, "Breathing and Exchange of Gases", { hasDiagrams: true }),
      ch(15, "Body Fluids and Circulation", { hasDiagrams: true }),
      ch(16, "Excretory Products and their Elimination", { hasDiagrams: true }),
      ch(17, "Locomotion and Movement", { hasDiagrams: true }),
      ch(18, "Neural Control and Coordination", { hasDiagrams: true }),
      ch(19, "Chemical Coordination and Integration"),
    ],
    "computer science": [
      ch(1, "Computer System"),
      ch(2, "Encoding Schemes and Number System"),
      ch(3, "Emerging Trends"),
      ch(4, "Introduction to Problem Solving"),
      ch(5, "Getting Started with Python"),
      ch(6, "Flow of Control"),
      ch(7, "Functions"),
      ch(8, "Strings"),
      ch(9, "Lists"),
      ch(10, "Tuples and Dictionaries"),
      ch(11, "Societal Impact"),
    ],
    economics: [
      ch(1, "Introduction to Statistics for Economics", { book: "Statistics" }),
      ch(2, "Collection of Data", { book: "Statistics" }),
      ch(3, "Organisation of Data", { book: "Statistics" }),
      ch(4, "Presentation of Data", { book: "Statistics" }),
      ch(5, "Measures of Central Tendency", { book: "Statistics", hasFormulas: true }),
      ch(6, "Correlation", { book: "Statistics", hasFormulas: true }),
      ch(7, "Index Numbers", { book: "Statistics", hasFormulas: true }),
      ch(8, "Introduction to Microeconomics", { book: "Microeconomics" }),
      ch(9, "Theory of Consumer Behaviour", { book: "Microeconomics", hasFormulas: true }),
      ch(10, "Production and Costs", { book: "Microeconomics", hasFormulas: true }),
      ch(11, "The Theory of the Firm under Perfect Competition", { book: "Microeconomics" }),
      ch(12, "Market Equilibrium", { book: "Microeconomics" }),
    ],
    accountancy: [
      ch(1, "Introduction to Accounting", { book: "Part I" }),
      ch(2, "Theory Base of Accounting", { book: "Part I" }),
      ch(3, "Recording of Transactions – I", { book: "Part I" }),
      ch(4, "Recording of Transactions – II", { book: "Part I" }),
      ch(5, "Bank Reconciliation Statement", { book: "Part I" }),
      ch(6, "Trial Balance and Rectification of Errors", { book: "Part I" }),
      ch(7, "Depreciation, Provisions and Reserves", { book: "Part I", hasFormulas: true }),
      ch(8, "Financial Statements – I", { book: "Part II" }),
      ch(9, "Financial Statements – II", { book: "Part II" }),
    ],
    "business studies": [
      ch(1, "Business, Trade and Commerce"),
      ch(2, "Forms of Business Organisation"),
      ch(3, "Private, Public and Global Enterprises"),
      ch(4, "Business Services"),
      ch(5, "Emerging Modes of Business"),
      ch(6, "Social Responsibilities of Business and Business Ethics"),
      ch(7, "Formation of a Company"),
      ch(8, "Sources of Business Finance"),
      ch(9, "MSME and Business Entrepreneurship"),
      ch(10, "Internal Trade"),
      ch(11, "International Business"),
    ],
  },

  // ======================== CLASS 10 ========================
  10: {
    mathematics: [
      ch(1, "Real Numbers", { hasFormulas: true }),
      ch(2, "Polynomials", { hasFormulas: true }),
      ch(3, "Pair of Linear Equations in Two Variables", { hasFormulas: true }),
      ch(4, "Quadratic Equations", { hasFormulas: true }),
      ch(5, "Arithmetic Progressions", { hasFormulas: true }),
      ch(6, "Triangles", { hasFormulas: true }),
      ch(7, "Coordinate Geometry", { hasFormulas: true }),
      ch(8, "Introduction to Trigonometry", { hasFormulas: true }),
      ch(9, "Some Applications of Trigonometry", { hasFormulas: true }),
      ch(10, "Circles", { hasFormulas: true }),
      ch(11, "Areas Related to Circles", { hasFormulas: true }),
      ch(12, "Surface Areas and Volumes", { hasFormulas: true }),
      ch(13, "Statistics", { hasFormulas: true }),
      ch(14, "Probability", { hasFormulas: true }),
    ],
    science: [
      ch(1, "Chemical Reactions and Equations", { hasFormulas: true }),
      ch(2, "Acids, Bases and Salts", { hasFormulas: true }),
      ch(3, "Metals and Non-metals"),
      ch(4, "Carbon and its Compounds", { hasFormulas: true }),
      ch(5, "Life Processes", { hasDiagrams: true }),
      ch(6, "Control and Coordination", { hasDiagrams: true }),
      ch(7, "How do Organisms Reproduce?", { hasDiagrams: true }),
      ch(8, "Heredity"),
      ch(9, "Light – Reflection and Refraction", { hasFormulas: true, hasDiagrams: true }),
      ch(10, "The Human Eye and the Colourful World", { hasDiagrams: true }),
      ch(11, "Electricity", { hasFormulas: true, hasDiagrams: true }),
      ch(12, "Magnetic Effects of Electric Current", { hasDiagrams: true }),
      ch(13, "Our Environment"),
    ],
    "social science": [
      ch(1, "The Rise of Nationalism in Europe", { book: "History" }),
      ch(2, "Nationalism in India", { book: "History" }),
      ch(3, "The Making of a Global World", { book: "History" }),
      ch(4, "The Age of Industrialisation", { book: "History" }),
      ch(5, "Print Culture and the Modern World", { book: "History" }),
      ch(6, "Resources and Development", { book: "Geography" }),
      ch(7, "Forest and Wildlife Resources", { book: "Geography" }),
      ch(8, "Water Resources", { book: "Geography" }),
      ch(9, "Agriculture", { book: "Geography" }),
      ch(10, "Minerals and Energy Resources", { book: "Geography" }),
      ch(11, "Manufacturing Industries", { book: "Geography" }),
      ch(12, "Lifelines of National Economy", { book: "Geography" }),
      ch(13, "Power-sharing", { book: "Civics" }),
      ch(14, "Federalism", { book: "Civics" }),
      ch(15, "Gender, Religion and Caste", { book: "Civics" }),
      ch(16, "Political Parties", { book: "Civics" }),
      ch(17, "Outcomes of Democracy", { book: "Civics" }),
      ch(18, "Development", { book: "Economics" }),
      ch(19, "Sectors of the Indian Economy", { book: "Economics" }),
      ch(20, "Money and Credit", { book: "Economics" }),
      ch(21, "Globalisation and the Indian Economy", { book: "Economics" }),
      ch(22, "Consumer Rights", { book: "Economics" }),
    ],
  },

  // ======================== CLASS 9 ========================
  9: {
    mathematics: [
      ch(1, "Number Systems", { hasFormulas: true }),
      ch(2, "Polynomials", { hasFormulas: true }),
      ch(3, "Coordinate Geometry", { hasFormulas: true }),
      ch(4, "Linear Equations in Two Variables", { hasFormulas: true }),
      ch(5, "Introduction to Euclid's Geometry"),
      ch(6, "Lines and Angles", { hasFormulas: true }),
      ch(7, "Triangles"),
      ch(8, "Quadrilaterals"),
      ch(9, "Circles"),
      ch(10, "Heron's Formula", { hasFormulas: true }),
      ch(11, "Surface Areas and Volumes", { hasFormulas: true }),
      ch(12, "Statistics", { hasFormulas: true }),
    ],
    science: [
      ch(1, "Matter in Our Surroundings"),
      ch(2, "Is Matter Around Us Pure?"),
      ch(3, "Atoms and Molecules", { hasFormulas: true }),
      ch(4, "Structure of the Atom", { hasDiagrams: true }),
      ch(5, "The Fundamental Unit of Life", { hasDiagrams: true }),
      ch(6, "Tissues", { hasDiagrams: true }),
      ch(7, "Motion", { hasFormulas: true }),
      ch(8, "Force and Laws of Motion", { hasFormulas: true }),
      ch(9, "Gravitation", { hasFormulas: true }),
      ch(10, "Work and Energy", { hasFormulas: true }),
      ch(11, "Sound", { hasFormulas: true, hasDiagrams: true }),
      ch(12, "Improvement in Food Resources"),
    ],
    "social science": [
      ch(1, "The French Revolution", { book: "History" }),
      ch(2, "Socialism in Europe and the Russian Revolution", { book: "History" }),
      ch(3, "Nazism and the Rise of Hitler", { book: "History" }),
      ch(4, "Forest Society and Colonialism", { book: "History" }),
      ch(5, "Pastoralists in the Modern World", { book: "History" }),
      ch(6, "India – Size and Location", { book: "Geography" }),
      ch(7, "Physical Features of India", { book: "Geography" }),
      ch(8, "Drainage", { book: "Geography" }),
      ch(9, "Climate", { book: "Geography" }),
      ch(10, "Natural Vegetation and Wildlife", { book: "Geography" }),
      ch(11, "Population", { book: "Geography" }),
      ch(12, "What is Democracy? Why Democracy?", { book: "Civics" }),
      ch(13, "Constitutional Design", { book: "Civics" }),
      ch(14, "Electoral Politics", { book: "Civics" }),
      ch(15, "Working of Institutions", { book: "Civics" }),
      ch(16, "Democratic Rights", { book: "Civics" }),
      ch(17, "The Story of Village Palampur", { book: "Economics" }),
      ch(18, "People as Resource", { book: "Economics" }),
      ch(19, "Poverty as a Challenge", { book: "Economics" }),
      ch(20, "Food Security in India", { book: "Economics" }),
    ],
  },

  // ======================== CLASS 8 ========================
  8: {
    mathematics: [
      ch(1, "Rational Numbers", { hasFormulas: true }),
      ch(2, "Linear Equations in One Variable", { hasFormulas: true }),
      ch(3, "Understanding Quadrilaterals"),
      ch(4, "Data Handling"),
      ch(5, "Squares and Square Roots", { hasFormulas: true }),
      ch(6, "Cubes and Cube Roots", { hasFormulas: true }),
      ch(7, "Comparing Quantities", { hasFormulas: true }),
      ch(8, "Algebraic Expressions and Identities", { hasFormulas: true }),
      ch(9, "Mensuration", { hasFormulas: true }),
      ch(10, "Exponents and Powers", { hasFormulas: true }),
      ch(11, "Direct and Inverse Proportions", { hasFormulas: true }),
      ch(12, "Factorisation", { hasFormulas: true }),
      ch(13, "Introduction to Graphs"),
    ],
    science: [
      ch(1, "Crop Production and Management"),
      ch(2, "Microorganisms: Friend and Foe", { hasDiagrams: true }),
      ch(3, "Coal and Petroleum"),
      ch(4, "Combustion and Flame", { hasDiagrams: true }),
      ch(5, "Conservation of Plants and Animals"),
      ch(6, "Reproduction in Animals", { hasDiagrams: true }),
      ch(7, "Reaching the Age of Adolescence"),
      ch(8, "Force and Pressure", { hasFormulas: true }),
      ch(9, "Friction"),
      ch(10, "Sound", { hasDiagrams: true }),
      ch(11, "Chemical Effects of Electric Current", { hasDiagrams: true }),
      ch(12, "Some Natural Phenomena"),
      ch(13, "Light", { hasDiagrams: true }),
    ],
  },

  // ======================== CLASS 7 ========================
  7: {
    mathematics: [
      ch(1, "Integers"),
      ch(2, "Fractions and Decimals"),
      ch(3, "Data Handling"),
      ch(4, "Simple Equations", { hasFormulas: true }),
      ch(5, "Lines and Angles"),
      ch(6, "The Triangle and its Properties", { hasFormulas: true }),
      ch(7, "Comparing Quantities", { hasFormulas: true }),
      ch(8, "Rational Numbers"),
      ch(9, "Perimeter and Area", { hasFormulas: true }),
      ch(10, "Algebraic Expressions", { hasFormulas: true }),
      ch(11, "Exponents and Powers", { hasFormulas: true }),
      ch(12, "Symmetry"),
      ch(13, "Visualising Solid Shapes"),
    ],
    science: [
      ch(1, "Nutrition in Plants", { hasDiagrams: true }),
      ch(2, "Nutrition in Animals", { hasDiagrams: true }),
      ch(3, "Heat"),
      ch(4, "Acids, Bases and Salts"),
      ch(5, "Physical and Chemical Changes"),
      ch(6, "Respiration in Organisms", { hasDiagrams: true }),
      ch(7, "Transportation in Animals and Plants", { hasDiagrams: true }),
      ch(8, "Reproduction in Plants", { hasDiagrams: true }),
      ch(9, "Motion and Time", { hasFormulas: true }),
      ch(10, "Electric Current and its Effects", { hasDiagrams: true }),
      ch(11, "Light", { hasDiagrams: true }),
      ch(12, "Forests: Our Lifeline"),
      ch(13, "Wastewater Story"),
    ],
  },

  // ======================== CLASS 6 ========================
  6: {
    mathematics: [
      ch(1, "Patterns in Mathematics", { book: "Ganita Prakash" }),
      ch(2, "Lines and Angles", { book: "Ganita Prakash" }),
      ch(3, "Number Play", { book: "Ganita Prakash" }),
      ch(4, "Data Handling and Presentation", { book: "Ganita Prakash" }),
      ch(5, "Prime Time", { book: "Ganita Prakash" }),
      ch(6, "Perimeter and Area", { book: "Ganita Prakash", hasFormulas: true }),
      ch(7, "Fractions", { book: "Ganita Prakash" }),
      ch(8, "Playing with Constructions", { book: "Ganita Prakash" }),
      ch(9, "Symmetry", { book: "Ganita Prakash" }),
      ch(10, "The Other Side of Zero", { book: "Ganita Prakash" }),
    ],
    science: [
      ch(1, "The Wonderful World of Science", { book: "Curiosity" }),
      ch(2, "Diversity in the Living World", { book: "Curiosity" }),
      ch(3, "Mindful Eating: A Path to a Healthy Body", { book: "Curiosity" }),
      ch(4, "Exploring Magnets", { book: "Curiosity" }),
      ch(5, "Measurement of Length and Motion", { book: "Curiosity" }),
      ch(6, "Materials Around Us", { book: "Curiosity" }),
      ch(7, "Temperature and its Measurement", { book: "Curiosity" }),
      ch(8, "A Journey through States of Water", { book: "Curiosity" }),
      ch(9, "Methods of Separation in Everyday Life", { book: "Curiosity" }),
      ch(10, "Living Creatures: Exploring their Characteristics", { book: "Curiosity" }),
      ch(11, "Nature's Treasures", { book: "Curiosity" }),
      ch(12, "Beyond Earth", { book: "Curiosity" }),
    ],
  },

  // ======================== CLASSES 1–5 ========================
  5: {
    mathematics: [
      ch(1, "The Fish Tale"),
      ch(2, "Shapes and Angles"),
      ch(3, "How Many Squares?"),
      ch(4, "Parts and Wholes"),
      ch(5, "Does it Look the Same?"),
      ch(6, "Be My Multiple, I'll be Your Factor"),
      ch(7, "Can You See the Pattern?"),
      ch(8, "Mapping Your Way"),
      ch(9, "Boxes and Sketches"),
      ch(10, "Tenths and Hundredths"),
      ch(11, "Area and its Boundary", { hasFormulas: true }),
      ch(12, "Smart Charts"),
      ch(13, "Ways to Multiply and Divide"),
      ch(14, "How Big? How Heavy?"),
    ],
    evs: [
      ch(1, "Super Senses"),
      ch(2, "A Snake Charmer's Story"),
      ch(3, "From Tasting to Digesting", { hasDiagrams: true }),
      ch(4, "Mangoes Round the Year"),
      ch(5, "Seeds and Seeds"),
      ch(6, "Every Drop Counts"),
      ch(7, "Experiments with Water"),
      ch(8, "A Treat for Mosquitoes"),
      ch(9, "Up You Go!"),
      ch(10, "Walls Tell Stories"),
      ch(11, "Sunita in Space"),
      ch(12, "What if it Finishes...?"),
    ],
  },
  4: {
    mathematics: [
      ch(1, "Building with Bricks"),
      ch(2, "Long and Short"),
      ch(3, "A Trip to Bhopal"),
      ch(4, "Tick-Tick-Tick"),
      ch(5, "The Way the World Looks"),
      ch(6, "The Junk Seller"),
      ch(7, "Jugs and Mugs"),
      ch(8, "Carts and Wheels"),
      ch(9, "Halves and Quarters"),
      ch(10, "Play with Patterns"),
      ch(11, "Tables and Shares"),
      ch(12, "How Heavy? How Light?"),
      ch(13, "Fields and Fences"),
      ch(14, "Smart Charts"),
    ],
    evs: [
      ch(1, "Going to School"),
      ch(2, "Ear to Ear"),
      ch(3, "A Day with Nandu"),
      ch(4, "The Story of Amrita"),
      ch(5, "Anita and the Honeybees"),
      ch(6, "Omana's Journey"),
      ch(7, "A River's Tale"),
      ch(8, "Basva's Farm"),
      ch(9, "Pochampalli"),
      ch(10, "Home and Abroad"),
    ],
  },
  3: {
    mathematics: [
      ch(1, "What's in a Name?", { book: "Maths Mela" }),
      ch(2, "Toy Joy", { book: "Maths Mela" }),
      ch(3, "Double Century", { book: "Maths Mela" }),
      ch(4, "Vacation with My Nani Maa", { book: "Maths Mela" }),
      ch(5, "Fun with Shapes", { book: "Maths Mela" }),
      ch(6, "House of Hundreds – I", { book: "Maths Mela" }),
      ch(7, "Raksha Bandhan", { book: "Maths Mela" }),
      ch(8, "Fair Share", { book: "Maths Mela" }),
      ch(9, "House of Hundreds – II", { book: "Maths Mela" }),
      ch(10, "Fun at Class Party!", { book: "Maths Mela" }),
      ch(11, "Filling and Lifting", { book: "Maths Mela" }),
      ch(12, "Give and Take", { book: "Maths Mela" }),
      ch(13, "Time Goes On", { book: "Maths Mela" }),
      ch(14, "The Surajkund Fair", { book: "Maths Mela" }),
    ],
    evs: [
      ch(1, "Our Families and Communities", { book: "Our Wondrous World" }),
      ch(2, "Life Around Us", { book: "Our Wondrous World" }),
      ch(3, "Gifts of Nature", { book: "Our Wondrous World" }),
      ch(4, "Things Around Us", { book: "Our Wondrous World" }),
    ],
  },
  2: {
    mathematics: [
      ch(1, "A Day at the Beach", { book: "Joyful Mathematics" }),
      ch(2, "Shapes Around Us", { book: "Joyful Mathematics" }),
      ch(3, "Fun with Numbers", { book: "Joyful Mathematics" }),
      ch(4, "Shadow Story (Togalu)", { book: "Joyful Mathematics" }),
      ch(5, "Playing with Lines", { book: "Joyful Mathematics" }),
      ch(6, "Decoration for Festival", { book: "Joyful Mathematics" }),
      ch(7, "Rani's Gift", { book: "Joyful Mathematics" }),
      ch(8, "Grouping and Sharing", { book: "Joyful Mathematics" }),
      ch(9, "Which Season is it?", { book: "Joyful Mathematics" }),
      ch(10, "Fun at the Fair", { book: "Joyful Mathematics" }),
      ch(11, "Data Handling", { book: "Joyful Mathematics" }),
    ],
  },
  1: {
    mathematics: [
      ch(1, "Finding the Furry Cat! (Pre-number Concepts)", { book: "Joyful Mathematics" }),
      ch(2, "What is Long? What is Round? (Shapes)", { book: "Joyful Mathematics" }),
      ch(3, "Mango Treat (Numbers 1 to 9)", { book: "Joyful Mathematics" }),
      ch(4, "Making 10 (Numbers 10 to 20)", { book: "Joyful Mathematics" }),
      ch(5, "How Many? (Addition & Subtraction of Single Digit)", { book: "Joyful Mathematics" }),
      ch(6, "Vegetable Farm (Addition & Subtraction up to 20)", { book: "Joyful Mathematics" }),
      ch(7, "Lina's Family (Measurement)", { book: "Joyful Mathematics" }),
      ch(8, "Fun with Numbers (Numbers 21 to 99)", { book: "Joyful Mathematics" }),
      ch(9, "Utsav (Patterns)", { book: "Joyful Mathematics" }),
      ch(10, "How do I Spend my Day? (Time)", { book: "Joyful Mathematics" }),
      ch(11, "How Many Times? (Multiplication)", { book: "Joyful Mathematics" }),
      ch(12, "How Much Can We Spend? (Money)", { book: "Joyful Mathematics" }),
      ch(13, "So Many Toys (Data Handling)", { book: "Joyful Mathematics" }),
    ],
  },
};

export function getNcertChapters(
  classLevel: number,
  subject: string | null | undefined
): NcertChapter[] {
  const byClass = NCERT_DB[classLevel];
  if (!byClass) return [];
  const norm = normalizeNcertSubject(subject);
  if (byClass[norm]) return byClass[norm];
  return [];
}

export function getSubjectsForClass(classLevel: number): string[] {
  const byClass = NCERT_DB[classLevel];
  if (!byClass) return ["Mathematics", "Science"];
  const labelMap: Record<string, string> = {
    mathematics: "Mathematics",
    science: "Science",
    physics: "Physics",
    chemistry: "Chemistry",
    biology: "Biology",
    "computer science": "Computer Science",
    "social science": "Social Science",
    economics: "Economics",
    accountancy: "Accountancy",
    "business studies": "Business Studies",
    evs: "EVS",
  };
  return Object.keys(byClass).map((k) => labelMap[k] ?? k);
}

/**
 * Builds an exact chapter-list constraint for Gemini prompts so it stays 100% aligned
 * with the latest rationalised NCERT book for the active class & subject.
 */
export function buildExactNcertChapterBlock(
  classLevel: number,
  subject: string
): string {
  const chapters = getNcertChapters(classLevel, subject);
  if (chapters.length === 0) return "";

  const list = chapters
    .map((c) => `Ch ${c.number}: ${c.title}`)
    .join(" | ");

  return `EXACT OFFICIAL NCERT CHAPTERS (Class ${classLevel} ${subject}): ${list}. Stay strictly aligned with these latest rationalised NCERT chapters; if the student asks a topic clearly from a different subject, set syllabusCheck.status = "different_subject" and set "subject" to the true NCERT subject.`;
}
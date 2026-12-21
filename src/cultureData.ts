/**
 * 0.24.0 culture data: 10 axes, 127 REAL_CULTURES (WVS / Inglehart–Welzel),
 * official bloc culture vectors from Tiago's Gemini calibration, origin metadata.
 */

export interface CultureAxisDef {
  id: string; name: string; minus: string; plus: string; family: "iw" | "meyer";
}
export const CULTURE_AXES: CultureAxisDef[] = [
  { id: "survival", name: "Survival vs Self-Expression", minus: "Survival", plus: "Self-Expression", family: "iw" },
  { id: "traditional", name: "Traditional vs Secular", minus: "Traditional", plus: "Secular-Rational", family: "iw" },
  { id: "communicating", name: "Communicating", minus: "Low-context", plus: "High-context", family: "meyer" },
  { id: "evaluating", name: "Evaluating", minus: "Direct negative", plus: "Indirect", family: "meyer" },
  { id: "persuading", name: "Persuading", minus: "Principles-first", plus: "Applications-first", family: "meyer" },
  { id: "leading", name: "Leading", minus: "Egalitarian", plus: "Hierarchical", family: "meyer" },
  { id: "deciding", name: "Deciding", minus: "Consensual", plus: "Top-down", family: "meyer" },
  { id: "trusting", name: "Trusting", minus: "Task-based", plus: "Relationship-based", family: "meyer" },
  { id: "disagreeing", name: "Disagreeing", minus: "Confrontational", plus: "Avoids confrontation", family: "meyer" },
  { id: "scheduling", name: "Scheduling", minus: "Linear-time", plus: "Flexible-time", family: "meyer" },
];
export const CULTURE_AXIS_COUNT = CULTURE_AXES.length; // 10
export const IW_AXIS_COUNT = 2;

export interface RealCulture { name: string; region: string; survival: number; traditional: number }
/** Inglehart–Welzel scores in original WVS units (tool maps slider = round(iw * 40)). */
export const REAL_CULTURES: RealCulture[] = [
  { name: "Albania", region: "African-Islamic", survival: -0.865, traditional: 0.091 },
  { name: "Algeria", region: "African-Islamic", survival: -1.233, traditional: -0.345 },
  { name: "Andorra", region: "Catholic Europe", survival: 1.89, traditional: 0.211 },
  { name: "Argentina", region: "Latin America", survival: 0.245, traditional: -0.35 },
  { name: "Armenia", region: "Orthodox Europe", survival: -1.111, traditional: -0.32 },
  { name: "Australia", region: "English-Speaking", survival: 2.158, traditional: -0.498 },
  { name: "Austria", region: "Catholic Europe", survival: 1.435, traditional: 0.218 },
  { name: "Azerbaijan", region: "African-Islamic", survival: -1.045, traditional: -0.243 },
  { name: "Bangladesh", region: "African-Islamic", survival: -1.257, traditional: -1.155 },
  { name: "Belarus", region: "Orthodox Europe", survival: -0.378, traditional: 0.504 },
  { name: "Belgium", region: "Catholic Europe", survival: 1.475, traditional: -0.214 },
  { name: "Bolivia", region: "Latin America", survival: -0.871, traditional: -0.967 },
  { name: "Bosnia Herzegovina", region: "Orthodox Europe", survival: -0.695, traditional: 0.285 },
  { name: "Brazil", region: "Latin America", survival: -0.406, traditional: -0.384 },
  { name: "Bulgaria", region: "Orthodox Europe", survival: -0.352, traditional: 1.094 },
  { name: "Burkina Faso", region: "African-Islamic", survival: -1.149, traditional: -0.878 },
  { name: "Canada", region: "English-Speaking", survival: 2.015, traditional: -0.203 },
  { name: "Chile", region: "Latin America", survival: -0.122, traditional: -0.093 },
  { name: "China", region: "Confucian", survival: 0.038, traditional: 0.756 },
  { name: "Colombia", region: "Latin America", survival: -0.505, traditional: -1.614 },
  { name: "Croatia", region: "Catholic Europe", survival: 0.12, traditional: 0.127 },
  { name: "Cyprus", region: "West & South Asia", survival: -0.482, traditional: -0.233 },
  { name: "Czechia", region: "Catholic Europe", survival: 1.082, traditional: 0.93 },
  { name: "Denmark", region: "Protestant Europe", survival: 2.957, traditional: 0.028 },
  { name: "Ecuador", region: "Latin America", survival: -0.725, traditional: -1.574 },
  { name: "Egypt", region: "African-Islamic", survival: -1.96, traditional: -0.274 },
  { name: "Estonia", region: "Orthodox Europe", survival: 0.178, traditional: 0.987 },
  { name: "Ethiopia", region: "African-Islamic", survival: -1.156, traditional: -0.546 },
  { name: "Finland", region: "Protestant Europe", survival: 1.963, traditional: 0.17 },
  { name: "France", region: "Catholic Europe", survival: 1.753, traditional: -0.034 },
  { name: "Georgia", region: "Orthodox Europe", survival: -1.338, traditional: -0.374 },
  { name: "Germany", region: "Protestant Europe", survival: 1.64, traditional: 0.823 },
  { name: "Ghana", region: "African-Islamic", survival: -1.407, traditional: -1.525 },
  { name: "Great Britain", region: "English-Speaking", survival: 2.022, traditional: -0.165 },
  { name: "Greece", region: "Orthodox Europe", survival: -0.196, traditional: 0.3 },
  { name: "Guatemala", region: "Latin America", survival: -0.509, traditional: -1.102 },
  { name: "Haiti", region: "Latin America", survival: -0.257, traditional: -0.774 },
  { name: "Hong Kong SAR", region: "Confucian", survival: 0.395, traditional: 1.378 },
  { name: "Hungary", region: "Catholic Europe", survival: 0.119, traditional: 0.692 },
  { name: "Iceland", region: "Protestant Europe", survival: 2.7, traditional: -0.337 },
  { name: "India", region: "West & South Asia", survival: -0.768, traditional: -0.369 },
  { name: "Indonesia", region: "West & South Asia", survival: -1.346, traditional: -0.445 },
  { name: "Iran", region: "African-Islamic", survival: -1.281, traditional: -0.247 },
  { name: "Iraq", region: "African-Islamic", survival: -1.595, traditional: -0.511 },
  { name: "Ireland", region: "English-Speaking", survival: 0.697, traditional: -1.121 },
  { name: "Italy", region: "Catholic Europe", survival: 0.617, traditional: 0.006 },
  { name: "Japan", region: "Confucian", survival: 1.231, traditional: 1.546 },
  { name: "Jordan", region: "African-Islamic", survival: -1.746, traditional: -1.103 },
  { name: "Kazakhstan", region: "African-Islamic", survival: -0.669, traditional: 0.009 },
  { name: "Kenya", region: "African-Islamic", survival: -0.568, traditional: -0.701 },
  { name: "Kosovo", region: "African-Islamic", survival: -0.779, traditional: -0.844 },
  { name: "Kuwait", region: "African-Islamic", survival: -0.654, traditional: -1.195 },
  { name: "Kyrgyzstan", region: "African-Islamic", survival: -0.935, traditional: -0.656 },
  { name: "Latvia", region: "Catholic Europe", survival: 0.001, traditional: 0.925 },
  { name: "Lebanon", region: "African-Islamic", survival: -1.034, traditional: 0.092 },
  { name: "Libya", region: "African-Islamic", survival: -1.526, traditional: -1.2 },
  { name: "Lithuania", region: "Catholic Europe", survival: -0.162, traditional: 1.099 },
  { name: "Luxembourg", region: "Catholic Europe", survival: 1.486, traditional: -0.051 },
  { name: "Macau SAR", region: "Confucian", survival: 0.598, traditional: 1.287 },
  { name: "Malaysia", region: "West & South Asia", survival: -0.703, traditional: -0.286 },
  { name: "Maldives", region: "African-Islamic", survival: -1.117, traditional: -1.098 },
  { name: "Mali", region: "African-Islamic", survival: -0.64, traditional: -1.13 },
  { name: "Malta", region: "Latin America", survival: -0.566, traditional: -1.192 },
  { name: "Mexico", region: "Latin America", survival: -0.137, traditional: -1.362 },
  { name: "Moldova", region: "Orthodox Europe", survival: -1.412, traditional: 0.997 },
  { name: "Mongolia", region: "Confucian", survival: 0.37, traditional: 0.848 },
  { name: "Montenegro", region: "Orthodox Europe", survival: -0.337, traditional: 0.115 },
  { name: "Morocco", region: "African-Islamic", survival: -1.399, traditional: -0.323 },
  { name: "Myanmar", region: "West & South Asia", survival: -1.38, traditional: -0.525 },
  { name: "Netherlands", region: "Protestant Europe", survival: 2.263, traditional: 0.077 },
  { name: "New Zealand", region: "English-Speaking", survival: 2.123, traditional: -0.527 },
  { name: "Nicaragua", region: "Latin America", survival: -0.975, traditional: -1.41 },
  { name: "Nigeria", region: "African-Islamic", survival: -1.343, traditional: -0.928 },
  { name: "North Ireland", region: "English-Speaking", survival: 0.939, traditional: -0.498 },
  { name: "North Macedonia", region: "Orthodox Europe", survival: -0.16, traditional: 0.175 },
  { name: "Northern Cyprus", region: "West & South Asia", survival: -0.763, traditional: 0.089 },
  { name: "Norway", region: "Protestant Europe", survival: 2.828, traditional: 0.124 },
  { name: "Pakistan", region: "African-Islamic", survival: -1.128, traditional: -0.883 },
  { name: "Palestine", region: "African-Islamic", survival: -1.613, traditional: -0.389 },
  { name: "Peru", region: "Latin America", survival: -0.814, traditional: -0.7 },
  { name: "Philippines", region: "Latin America", survival: -0.488, traditional: -1.23 },
  { name: "Poland", region: "Catholic Europe", survival: -0.192, traditional: -0.342 },
  { name: "Portugal", region: "Catholic Europe", survival: -0.19, traditional: -0.261 },
  { name: "Puerto Rico", region: "Latin America", survival: 0.083, traditional: -1.529 },
  { name: "Qatar", region: "African-Islamic", survival: -1.113, traditional: -2.028 },
  { name: "Romania", region: "Orthodox Europe", survival: -1.135, traditional: 0.192 },
  { name: "Russia", region: "Orthodox Europe", survival: -0.539, traditional: 0.645 },
  { name: "Rwanda", region: "African-Islamic", survival: -1.243, traditional: -0.891 },
  { name: "Serbia", region: "Orthodox Europe", survival: -0.276, traditional: 0.538 },
  { name: "Singapore", region: "West & South Asia", survival: 0.063, traditional: 0.054 },
  { name: "Slovakia", region: "Catholic Europe", survival: 0.266, traditional: 0.458 },
  { name: "Slovenia", region: "Catholic Europe", survival: 1.044, traditional: 0.538 },
  { name: "South Africa", region: "African-Islamic", survival: -0.329, traditional: -0.592 },
  { name: "South Korea", region: "Confucian", survival: 0.045, traditional: 1.289 },
  { name: "Spain", region: "Catholic Europe", survival: 1.005, traditional: 0.003 },
  { name: "Sweden", region: "Protestant Europe", survival: 3.054, traditional: 0.48 },
  { name: "Switzerland", region: "Protestant Europe", survival: 2.169, traditional: 0.024 },
  { name: "Taiwan ROC", region: "Confucian", survival: -0.113, traditional: 1.442 },
  { name: "Tajikistan", region: "African-Islamic", survival: -0.846, traditional: -1.157 },
  { name: "Thailand", region: "West & South Asia", survival: -0.204, traditional: -0.099 },
  { name: "Trinidad and Tobago", region: "Latin America", survival: -0.942, traditional: -1.576 },
  { name: "Tunisia", region: "African-Islamic", survival: -1.648, traditional: -0.162 },
  { name: "Turkey", region: "African-Islamic", survival: -1.135, traditional: -0.414 },
  { name: "Ukraine", region: "Orthodox Europe", survival: -0.711, traditional: 0.685 },
  { name: "United States", region: "English-Speaking", survival: 1.177, traditional: -0.413 },
  { name: "Uruguay", region: "Latin America", survival: 0.72, traditional: -0.467 },
  { name: "Uzbekistan", region: "African-Islamic", survival: -0.326, traditional: -1.278 },
  { name: "Venezuela", region: "Latin America", survival: -0.621, traditional: -0.893 },
  { name: "Vietnam", region: "West & South Asia", survival: 0.151, traditional: -0.507 },
  { name: "Yemen", region: "African-Islamic", survival: -1.588, traditional: -0.958 },
  { name: "Zambia", region: "African-Islamic", survival: -1.038, traditional: -0.136 },
  { name: "Zimbabwe", region: "African-Islamic", survival: -1.59, traditional: -0.515 },
  { name: "Israel", region: "West & South Asia", survival: 0.35, traditional: 0.15 },
  { name: "Saudi Arabia", region: "African-Islamic", survival: -0.55, traditional: -1.2 },
  { name: "United Arab Emirates", region: "African-Islamic", survival: -0.4, traditional: -0.85 },
  { name: "Syria", region: "African-Islamic", survival: -0.9, traditional: -1.1 },
  { name: "Afghanistan", region: "African-Islamic", survival: -1.2, traditional: -1.4 },
  { name: "Cuba", region: "Latin America", survival: -0.35, traditional: -0.55 },
  { name: "Dominican Republic", region: "Latin America", survival: -0.25, traditional: -0.7 },
  { name: "El Salvador", region: "Latin America", survival: -0.4, traditional: -0.95 },
  { name: "Costa Rica", region: "Latin America", survival: -0.15, traditional: -0.6 },
  { name: "Paraguay", region: "Latin America", survival: -0.3, traditional: -0.85 },
  { name: "Tanzania", region: "African-Islamic", survival: -0.7, traditional: -0.9 },
  { name: "Mozambique", region: "African-Islamic", survival: -0.85, traditional: -1.15 },
  { name: "Angola", region: "African-Islamic", survival: -0.95, traditional: -1.0 },
  { name: "Sudan", region: "African-Islamic", survival: -1.1, traditional: -1.25 },
  { name: "Somalia", region: "African-Islamic", survival: -1.35, traditional: -1.5 },
];

/** 14 Earth origin culture labels (same strings as 0.22.0 CULTURES). */
export const ORIGIN_CULTURES = [
  "American", "Chinese", "Corporate American", "Corporate Chinese", "European", "Russian", "Commonwealth", "Latin", "African", "Caliphate", "South Asian", "East Asian", "Indochinese", "International",
] as const;
export type OriginCulture = typeof ORIGIN_CULTURES[number];

/** Corporate variants share a civilization family with their parent society (heritage overlap). */
export const ORIGIN_FAMILY: Record<string, string> = {
  "Corporate American": "American", American: "American",
  "Corporate Chinese": "Chinese", Chinese: "Chinese",
  European: "European", Russian: "Russian", Commonwealth: "Commonwealth",
  Latin: "Latin", African: "African", Caliphate: "Caliphate",
  "South Asian": "South Asian", "East Asian": "East Asian", Indochinese: "Indochinese",
  International: "International",
};

export interface OriginMeta {
  language: string; religion: string; religionRite?: string;
}
export const ORIGIN_META: Record<string, OriginMeta> = {
  "American": { language: "English", religion: "Christian", religionRite: "Protestant" },
  "Chinese": { language: "Mandarin", religion: "Folk" },
  "Corporate American": { language: "English", religion: "Christian", religionRite: "Protestant" },
  "Corporate Chinese": { language: "Mandarin", religion: "Folk" },
  "European": { language: "European", religion: "Mixed" },
  "Russian": { language: "Russian", religion: "Christian", religionRite: "Orthodox" },
  "Commonwealth": { language: "English", religion: "Christian", religionRite: "Protestant" },
  "Latin": { language: "Spanish", religion: "Christian", religionRite: "Catholic" },
  "African": { language: "African", religion: "Mixed" },
  "Caliphate": { language: "Arabic", religion: "Islam" },
  "South Asian": { language: "Hindi", religion: "Hindu" },
  "East Asian": { language: "East Asian", religion: "Folk" },
  "Indochinese": { language: "Indochinese", religion: "Buddhist" },
  "International": { language: "International", religion: "Irreligious" },
};

export interface BlocCulture {
  name: string; origin: OriginCulture; vec: number[]; language: string;
  religion: string; religionRite?: string;
}
export const BLOC_CULTURE: Record<string, BlocCulture> = {
  "United States": { name: "United States", origin: "American", vec: [47, -17, -55, -45, 35, -25, -15, -50, -30, -45], language: "English", religion: "Christian", religionRite: "Protestant" },
  "China": { name: "China", origin: "Chinese", vec: [2, 30, 55, 45, 30, 65, 75, 40, 45, -20], language: "Mandarin", religion: "Folk" },
  "SpaceX": { name: "SpaceX", origin: "Corporate American", vec: [65, 25, -65, -60, 55, -15, -20, -75, -45, -65], language: "English", religion: "Christian", religionRite: "Protestant" },
  "Corporate China": { name: "Corporate China", origin: "Corporate Chinese", vec: [15, 45, 35, 25, 45, 60, 70, 15, 25, -45], language: "Mandarin", religion: "Folk" },
  "European Union": { name: "European Union", origin: "European", vec: [55, 10, 10, 15, -20, -20, -35, -15, 10, -20], language: "European", religion: "Mixed" },
  "Russian Federation": { name: "Russian Federation", origin: "Russian", vec: [-22, 26, 40, 35, -15, 75, 80, 55, 30, 25], language: "Russian", religion: "Christian", religionRite: "Orthodox" },
  "British Commonwealth": { name: "British Commonwealth", origin: "Commonwealth", vec: [81, -7, -35, 30, -10, -15, -10, -25, 25, -25], language: "English", religion: "Christian", religionRite: "Protestant" },
  "Latin Federation": { name: "Latin Federation", origin: "Latin", vec: [-22, -38, 45, 30, -25, 40, 25, 65, -15, 55], language: "Spanish", religion: "Christian", religionRite: "Catholic" },
  "African Union": { name: "African Union", origin: "African", vec: [-42, -30, 50, 40, -10, 55, 35, 70, 20, 50], language: "African", religion: "Mixed" },
  "New Caliphate": { name: "New Caliphate", origin: "Caliphate", vec: [-52, -52, 65, 45, -55, 70, 65, 75, 35, 35], language: "Arabic", religion: "Islam" },
  "South Asian Commonwealth": { name: "South Asian Commonwealth", origin: "South Asian", vec: [-31, -15, 55, 50, -20, 45, 20, 65, 25, 45], language: "Hindi", religion: "Hindu" },
  "East Asian Pacific Alliance": { name: "East Asian Pacific Alliance", origin: "East Asian", vec: [20, 48, 60, 55, 25, 55, 45, 45, 50, -35], language: "East Asian", religion: "Folk" },
  "Dominion of Indochina": { name: "Dominion of Indochina", origin: "Indochinese", vec: [-25, -10, 50, 45, 20, 50, 50, 55, 35, 25], language: "Indochinese", religion: "Buddhist" },
  "United Nations": { name: "United Nations", origin: "International", vec: [35, 15, 15, 25, -35, -30, -50, -10, 25, -20], language: "International", religion: "Irreligious" },
};

/** Meyer latent factors used as a prior when sampling founder kicks and isolation drift. */
// C: communicating, evaluating, trusting, scheduling, disagreeing
// H: leading, deciding
// P: persuading (weakly opposite C)
export const MEYER_FACTOR_C = [0, 0, 1, 1, 0, 0, 0, 1, 1, 1];
export const MEYER_FACTOR_H = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0];
export const MEYER_FACTOR_P = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0];

export const CULTURE_MODIFIERS: { axis: number; pos: string; neg: string }[] = [
  { axis: 2, pos: "High-Context", neg: "Low-Context" },
  { axis: 5, pos: "Hierarchical", neg: "Egalitarian" },
  { axis: 7, pos: "Relationship-Trust", neg: "Task-Trust" },
  { axis: 9, pos: "Flexible-Time", neg: "Linear-Time" },
];

export const BODY_ETHNONYM: Record<string, string> = { Moon: "Selenites", Mars: "Areans", Belt: "Belters", Venus: "Cythereans", Mercury: "Hermeans", Jupiter: "Jovians", Saturn: "Kronians" };
export const FAMILY_ROOT: Record<string, string> = {
  American: "Anglo", "Corporate American": "Anglo", Chinese: "Sino", "Corporate Chinese": "Sino",
  European: "Euro", Russian: "Russo", Commonwealth: "Anglo", Latin: "Hispanic",
  African: "Afro", Caliphate: "Arab", "South Asian": "Indo", "East Asian": "East Asian",
  Indochinese: "Indochinese", International: "Solar",
};

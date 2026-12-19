// Données fictives du mode démo : profil de CV, questions types et génération d'un rapport.
// Rien ici ne vient d'une IA : ce sont des contenus fixes qui servent à tester l'interface.

import type { CriteriaScores, CvProfile, InterviewType, QuestionEvaluation, Report } from "@/types";
import type { MockSimulation } from "./store";

export function sampleProfile(): CvProfile {
  return {
    skills: ["Java", "Spring Boot", "PostgreSQL", "React", "TypeScript", "Docker", "Git", "API REST"],
    experiences: [
      {
        title: "Stagiaire développeur backend",
        company: "TechNova",
        period: "Été 2025",
        description: "Développement d'une API REST et écriture de tests unitaires.",
      },
      {
        title: "Projet académique : plateforme de gestion",
        company: "École d'ingénieurs",
        period: "2024 – 2025",
        description: "Conception et réalisation d'une application web en équipe de deux personnes.",
      },
    ],
    education: [
      { degree: "Cycle ingénieur – Informatique", institution: "EMSI", period: "2023 – 2026" },
      { degree: "Classes préparatoires", institution: "Lycée technique", period: "2021 – 2023" },
    ],
    projects: [
      {
        name: "Application de gestion de tâches",
        description: "Application web avec authentification et tableau de bord.",
        technologies: ["React", "Spring Boot", "PostgreSQL"],
      },
      {
        name: "API de réservation",
        description: "API REST documentée avec tests automatisés.",
        technologies: ["Java", "Docker"],
      },
    ],
  };
}

const TECHNICAL = [
  "Présentez-vous en quelques minutes et expliquez ce qui vous attire dans le poste de {position}.",
  "Décrivez un projet technique récent dont vous êtes fier(ère). Quel était votre rôle et quels choix avez-vous faits ?",
  "Quelles technologies de votre CV maîtrisez-vous le mieux, et comment les utiliseriez-vous dans un poste de {position} ?",
  "Expliquez comment vous structureriez une application web, de la conception à la mise en production.",
  "Racontez un bug difficile que vous avez rencontré. Comment l'avez-vous analysé puis corrigé ?",
  "Comment garantissez-vous la qualité de votre code (tests, revues de code, bonnes pratiques) ?",
  "Comment protégeriez-vous les données sensibles des utilisateurs dans une application ?",
  "Quelles compétences techniques souhaitez-vous développer en priorité dans les prochains mois ?",
];

const HR = [
  "Parlez-moi de votre parcours et de ce qui vous a mené vers le poste de {position}.",
  "Pourquoi souhaitez-vous rejoindre notre entreprise ?",
  "Quelles sont vos principales qualités et vos axes de progression ?",
  "Décrivez une situation où vous avez travaillé en équipe pour atteindre un objectif commun.",
  "Racontez un désaccord avec un collègue. Comment l'avez-vous résolu ?",
  "Comment organisez-vous votre travail lorsque plusieurs échéances approchent ?",
  "Où vous voyez-vous professionnellement dans trois ans ?",
  "Quelles questions souhaitez-vous poser sur le poste ou l'entreprise ?",
];

export function buildQuestions(
  type: InterviewType,
  position: string,
  count: number,
): { orderNumber: number; questionText: string }[] {
  let source: string[];
  if (type === "TECHNICAL") source = TECHNICAL;
  else if (type === "HR") source = HR;
  else source = [TECHNICAL[0], HR[1], TECHNICAL[1], HR[3], TECHNICAL[4], HR[4], TECHNICAL[2], HR[6]];
  return source.slice(0, Math.min(count, source.length)).map((text, index) => ({
    orderNumber: index + 1,
    questionText: text.replace("{position}", position),
  }));
}

function hashString(value: string): number {
  let h = 5381;
  for (let i = 0; i < value.length; i++) h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}
const clamp = (n: number) => Math.max(0, Math.min(10, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

const FEEDBACKS = {
  high: "Réponse solide et bien argumentée. Vous couvrez l'essentiel des points attendus avec des exemples précis.",
  mid: "Réponse correcte mais qui gagnerait à être plus développée. Ajoutez un exemple concret ou un résultat chiffré.",
  low: "Réponse trop courte ou trop générale. Reprenez la question point par point et illustrez avec une expérience vécue.",
};

const STRENGTHS: Record<keyof CriteriaScores, string> = {
  relevance: "Vos réponses restent centrées sur la question posée.",
  accuracy: "Le contenu factuel et technique est globalement juste.",
  completeness: "Vous abordez la plupart des points attendus.",
  clarity: "Vos explications sont claires et bien structurées.",
};
const IMPROVEMENTS: Record<keyof CriteriaScores, string> = {
  relevance: "Restez plus proche de la question : annoncez d'abord votre réponse, puis détaillez.",
  accuracy: "Soignez la précision des termes et appuyez-vous sur des exemples vérifiables.",
  completeness: "Développez davantage : contexte, actions menées et résultats obtenus.",
  clarity: "Structurez vos réponses (contexte, action, résultat) pour gagner en clarté.",
};

/** Fabrique un rapport plausible à partir des réponses : DÉMONSTRATION uniquement, pas d'IA. */
export function buildReport(sim: MockSimulation): Report {
  const keys: (keyof CriteriaScores)[] = ["relevance", "accuracy", "completeness", "clarity"];
  const evaluations: QuestionEvaluation[] = [];

  for (const question of sim.questions) {
    const answer = sim.answers.find((a) => a.questionId === question.id);
    if (!answer) continue;
    const base = 5 + Math.min(3, Math.floor(answer.content.length / 70));
    const scores = {} as CriteriaScores;
    for (const key of keys) scores[key] = clamp(base + (hashString(answer.content + key) % 3) - 1);
    const scoreGlobal = round1(keys.reduce((sum, k) => sum + scores[k], 0) / keys.length);
    evaluations.push({
      questionId: question.id,
      orderNumber: question.orderNumber,
      questionText: question.questionText,
      answerContent: answer.content,
      mode: answer.mode,
      scores,
      scoreGlobal,
      feedback: scoreGlobal >= 7.5 ? FEEDBACKS.high : scoreGlobal >= 6 ? FEEDBACKS.mid : FEEDBACKS.low,
    });
  }

  const count = Math.max(1, evaluations.length);
  const average = (key: keyof CriteriaScores) => round1(evaluations.reduce((s, e) => s + e.scores[key], 0) / count);
  const criteriaScores: CriteriaScores = {
    relevance: average("relevance"),
    accuracy: average("accuracy"),
    completeness: average("completeness"),
    clarity: average("clarity"),
  };
  const globalScore = round1(evaluations.reduce((s, e) => s + e.scoreGlobal, 0) / count);
  const ranked = [...keys].sort((a, b) => criteriaScores[b] - criteriaScores[a]);

  return {
    simulationId: sim.id,
    globalScore,
    criteriaScores,
    strengths: ranked.slice(0, 2).map((k) => STRENGTHS[k]),
    improvements: ranked.slice(-2).reverse().map((k) => IMPROVEMENTS[k]),
    summary:
      `Vous avez répondu à ${evaluations.length} question(s) pour le poste « ${sim.targetPosition} ». ` +
      `Votre score global est de ${round1(globalScore)}/10. Ce bilan est indicatif : il vous aide à identifier ` +
      `des pistes de progression et ne mesure pas de façon absolue vos compétences.`,
    generatedAt: new Date().toISOString(),
    evaluations,
  };
}

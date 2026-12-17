import type { ClassBandOption } from "@/types/curriculum";

export const CLASS_BANDS: ClassBandOption[] = [
  {
    id: "class-1-5",
    label: "Class 1 – 5",
    subtitle: "Primary School • Stories, Basics & Visuals",
    classes: [1, 2, 3, 4, 5],
    defaultSubjects: ["Maths", "English", "Hindi", "EVS"],
  },
  {
    id: "class-6-10",
    label: "Class 6 – 10",
    subtitle: "Middle & High School • All NCERT / Board Subjects",
    classes: [6, 7, 8, 9, 10],
    defaultSubjects: [
      "Science",
      "Maths",
      "Social Science",
      "English",
      "Hindi",
      "Sanskrit",
      "Computer / IT",
    ],
  },
  {
    id: "class-11-12",
    label: "Class 11 – 12",
    subtitle: "Senior Secondary • Science, Commerce, Arts & All Streams",
    classes: [11, 12],
    streams: [
      {
        id: "science",
        label: "Science (PCM / PCB / PCMB)",
        shortLabel: "Science",
        description: "Derivations, diagrams, numericals & reactions",
        subjects: [
          "Physics",
          "Chemistry",
          "Maths",
          "Biology",
          "Computer Science",
        ],
        competitiveTags: ["JEE", "NEET", "CUET"],
      },
      {
        id: "commerce",
        label: "Commerce",
        shortLabel: "Commerce",
        description: "Balance sheets, entries, curves & business cases",
        subjects: [
          "Accountancy",
          "Economics",
          "Business Studies",
          "Applied Maths",
        ],
        competitiveTags: ["CUET", "CA Foundation"],
      },
      {
        id: "arts",
        label: "Arts / Humanities",
        shortLabel: "Arts",
        description: "Timelines, maps, concepts & answer-writing flow",
        subjects: [
          "History",
          "Political Science",
          "Geography",
          "Psychology",
          "Sociology",
          "Economics",
        ],
        competitiveTags: ["CUET"],
      },
      {
        id: "languages-electives",
        label: "Languages & Electives",
        shortLabel: "Languages",
        description: "Literature, writing skills & practical electives",
        subjects: [
          "English",
          "Hindi",
          "Physical Education",
          "Informatics Practices (IP)",
        ],
        competitiveTags: ["CUET"],
      },
    ],
  },
];
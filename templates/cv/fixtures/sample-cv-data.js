// Data PALSU/ilustratif untuk tes dan pemeriksaan tata letak. Bukan data nyata (bukan dari seed/PDF).
// Telepon di bawah sengaja fiktif; varian public tidak memiliki kunci phone.
export const FAKE_PHONE = "+00 000 0000 0000";

const base = {
  header: {
    fullName: "Jane Sample Doe",
    location: "Sampletown, Exampleland",
    email: "jane.sample@example.test",
    github: { label: "github.com/example-user", url: "https://github.com/example-user" },
  },
  summary:
    "Fullstack web developer with several years of experience building internal dashboards and monitoring systems. " +
    "Strong in both backend and frontend work, plus quick to adapt to new technologies and deliver maintainable solutions.",
  education: [
    {
      period: "2014 – 2018",
      major: "Computer Science",
      institution: "Example State University",
      gpa: "3.50",
      thesis: "Sample Classification of Fruit Images Using a Convolutional Network.",
    },
  ],
  experience: [
    {
      title: "Senior Sample Engineer",
      organization: "Example Corp",
      location: "Exampleland",
      period: "04/2023 – Present",
      bullets: [
        "Built an internal reporting dashboard with Node.js, PostgreSQL, and React.",
        "Designed a queue-based sync service that moves gate data to a central database.",
        "Mentored two junior developers and reviewed their pull requests.",
      ],
    },
    {
      title: "Junior Sample Developer",
      organization: "Sample Institute",
      location: "Sampletown",
      period: "09/2018 – 03/2023",
      bullets: ["Maintained the institute website and its content tools."],
    },
  ],
  projectExperience: [
    { title: "Alpha Monitoring System", description: "Realtime monitoring dashboard. Stack: Laravel, React, MySQL." },
    { title: "Beta Hub & Beta Rest", description: "Two apps for staff and visitors. Stack: Next.js, Tailwind." },
  ],
  personalProjects: [
    { title: "Todo Sample", description: "Task manager with offline support." },
    { title: "Lib Sample", description: "Small utility library." },
  ],
  earlierProjects: {
    subtitle: "Earlier projects (Laravel, MySQL, Bootstrap):",
    items: ["Sample inventory app.", "Sample booking app."],
  },
  certifications: [
    {
      title: "Sample Web Bootcamp",
      organization: "Example Academy",
      location: "Online",
      period: "09/2021 – 10/2021",
      bullets: ["Completed a full-stack curriculum."],
    },
  ],
  skills: [
    { label: "Backend", rows: [{ text: "Node.js, Express, PHP" }, { label: "RDBMS", text: "PostgreSQL, MySQL" }] },
    { label: "Frontend", rows: [{ text: "React, Tailwind CSS" }] },
    { label: "Tools", rows: [{ text: "Git, Docker" }] },
  ],
  languages: ["Indonesian", "English"],
};

export const sampleCvPublic = { variant: "public", ...structuredClone(base) };

export const sampleCvFull = {
  variant: "full",
  ...structuredClone(base),
  header: { ...structuredClone(base.header), phone: FAKE_PHONE },
};

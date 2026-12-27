import { User, SkillRecord, Project, Attempt } from '../models.js';
import { currentFilter } from './scoring.js';

/** Only fields the candidate allows. Email, phone and resume are never included. */
export async function buildPassport(profile) {
  const v = profile.visibility;
  const [user, records, projects, attempts] = await Promise.all([
    User.findById(profile.user),
    SkillRecord.find({ candidate: profile.user, ...currentFilter() }).populate('skill', 'name').sort({ score: -1 }),
    v.projects ? Project.find({ candidate: profile.user, status: 'verified' }) : [],
    v.history ? Attempt.find({ candidate: profile.user, status: 'evaluated' }).populate('assessment', 'title').sort({ evaluatedAt: -1 }) : [],
  ]);
  return {
    slug: profile.slug,
    name: user.name,
    photo: v.photo ? profile.photo : undefined,
    location: profile.location,
    experienceYears: profile.experienceYears,
    education: v.education
      ? { qualification: profile.qualification, college: profile.college, graduationYear: profile.graduationYear }
      : undefined,
    links: { github: profile.github, linkedin: profile.linkedin, portfolio: profile.portfolio },
    skills: records.map((r) => ({
      name: r.skill.name,
      score: v.scores ? r.score : undefined,
      level: v.scores ? r.level : undefined,
      coverage: v.scores ? r.coverage : undefined,
      methods: r.methods,
      verifiedAt: r.verifiedAt,
    })),
    projects: projects.map((p) => ({
      title: p.title, description: p.description, techStack: p.techStack,
      repoUrl: p.repoUrl, liveUrl: p.liveUrl, verifiedAt: p.verifiedAt,
    })),
    history: attempts.map((a) => ({
      title: a.assessment?.title, percentage: v.scores ? a.percentage : undefined, passed: a.passed, date: a.evaluatedAt,
    })),
  };
}

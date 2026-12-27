import mongoose from 'mongoose';

const { Schema } = mongoose;
const ref = (model, extra = {}) => ({ type: Schema.Types.ObjectId, ref: model, ...extra });
const make = (name, def, indexes = []) => {
  const schema = new Schema(def, { timestamps: true });
  indexes.forEach(([fields, options]) => schema.index(fields, options));
  return mongoose.model(name, schema);
};

export const ROLES = ['candidate', 'evaluator', 'recruiter', 'institute', 'admin'];
export const CRITERIA = { knowledge: 15, implementation: 35, problemSolving: 20, functionality: 20, codeQuality: 10 };
export const QUESTION_TYPES = ['single', 'multiple', 'coding', 'debugging', 'practical'];

export const User = make('User', {
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true },
  status: { type: String, enum: ['active', 'pending', 'deactivated'], default: 'active' },
  emailVerified: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
  verifyHash: { type: String, select: false },
  resetHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
});

export const CandidateProfile = make('CandidateProfile', {
  user: ref('User', { required: true, unique: true }),
  slug: { type: String, required: true, unique: true },
  phone: String,
  photo: String,
  resume: String,
  qualification: String,
  college: String,
  graduationYear: Number,
  experienceYears: { type: Number, default: 0 },
  location: String,
  availability: { type: String, enum: ['immediate', 'notice', 'not_looking'], default: 'immediate' },
  github: String,
  linkedin: String,
  portfolio: String,
  interests: [String],
  visibility: {
    public: { type: Boolean, default: false },
    photo: { type: Boolean, default: true },
    education: { type: Boolean, default: true },
    scores: { type: Boolean, default: true },
    projects: { type: Boolean, default: true },
    history: { type: Boolean, default: false },
  },
});

// Recruiter company or training institute, depending on the owner's role.
export const Organization = make('Organization', {
  user: ref('User', { required: true, unique: true }),
  name: { type: String, required: true },
  website: String,
  location: String,
  description: String,
});

export const SkillCategory = make('SkillCategory', { name: { type: String, required: true, unique: true } });
export const Skill = make('Skill', {
  name: { type: String, required: true, unique: true },
  category: ref('SkillCategory', { required: true }),
  active: { type: Boolean, default: true },
});
export const SkillRequest = make('SkillRequest', {
  candidate: ref('User', { required: true }),
  name: { type: String, required: true },
  status: { type: String, enum: ['open', 'added', 'declined'], default: 'open' },
});
export const CandidateSkill = make('CandidateSkill', {
  candidate: ref('User', { required: true }),
  skill: ref('Skill', { required: true }),
}, [[{ candidate: 1, skill: 1 }, { unique: true }]]);

const testCase = new Schema({ input: String, expected: String }, { _id: false });
export const Question = make('Question', {
  assessment: ref('Assessment', { required: true, index: true }),
  type: { type: String, enum: QUESTION_TYPES, required: true },
  prompt: { type: String, required: true },
  options: [String],
  correct: [Number],
  starterCode: String,
  language: String,
  testCases: [testCase],
  marks: { type: Number, required: true, min: 1 },
});

export const Assessment = make('Assessment', {
  title: { type: String, required: true },
  skill: ref('Skill', { required: true }),
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
  durationMinutes: { type: Number, required: true, min: 1 },
  passingScore: { type: Number, default: 60, min: 0, max: 100 },
  attemptLimit: { type: Number, default: 3, min: 1 },
  instructions: String,
  evaluationCriteria: String,
  availableFrom: Date,
  availableTo: Date,
  status: { type: String, enum: ['draft', 'published', 'active', 'closed', 'archived'], default: 'draft' },
  createdBy: ref('User'),
});

const answer = new Schema({
  question: ref('Question'),
  selected: [Number],
  code: String,
  marks: Number,
  comment: String,
}, { _id: false });

export const Attempt = make('Attempt', {
  candidate: ref('User', { required: true }),
  assessment: ref('Assessment', { required: true }),
  status: { type: String, enum: ['in_progress', 'submitted', 'evaluated', 'expired'], default: 'in_progress' },
  startedAt: Date,
  expiresAt: Date,
  submittedAt: Date,
  evaluatedAt: Date,
  answers: [answer],
  evaluator: ref('User'),
  score: Number,
  totalMarks: Number,
  percentage: Number,
  passed: Boolean,
  criteria: { type: Map, of: Number },
  feedback: String,
}, [
  [{ candidate: 1, assessment: 1 }, { unique: true, partialFilterExpression: { status: 'in_progress' } }],
  [{ evaluator: 1, status: 1 }],
]);

export const Project = make('Project', {
  candidate: ref('User', { required: true, index: true }),
  title: { type: String, required: true },
  description: String,
  skills: [ref('Skill')],
  techStack: [String],
  repoUrl: String,
  liveUrl: String,
  screenshots: [String],
  documentation: String,
  contribution: String,
  completedOn: Date,
  status: {
    type: String,
    enum: ['draft', 'pending_review', 'under_review', 'revision_required', 'verified', 'rejected'],
    default: 'draft',
  },
  evaluator: ref('User'),
  verifiedAt: Date,
});

// History of manual reviews. Rows are only ever added.
export const Evaluation = make('Evaluation', {
  project: ref('Project'),
  attempt: ref('Attempt'),
  evaluator: ref('User', { required: true }),
  decision: String,
  criteria: { type: Map, of: Number },
  score: Number,
  feedback: { type: String, required: true },
});

export const SkillRecord = make('SkillRecord', {
  candidate: ref('User', { required: true }),
  skill: ref('Skill', { required: true }),
  score: Number,
  level: String,
  coverage: Number,
  criteria: { type: Map, of: Number },
  methods: [String],
  attempts: [ref('Attempt')],
  projects: [ref('Project')],
  verifiedAt: Date,
  expiresAt: Date,
  revokedAt: Date,
  adjustedScore: Number,
  adjustedAt: Date,
}, [[{ candidate: 1, skill: 1 }, { unique: true }], [{ skill: 1, score: -1 }]]);

export const VerificationRecord = make('VerificationRecord', {
  candidate: ref('User', { required: true, index: true }),
  skill: ref('Skill', { required: true }),
  action: { type: String, enum: ['verified', 'updated', 'adjusted', 'revoked'] },
  score: Number,
  method: String,
  source: String,
  reason: String,
  actor: ref('User'),
});

export const ReviewRequest = make('ReviewRequest', {
  candidate: ref('User', { required: true }),
  attempt: ref('Attempt'),
  project: ref('Project'),
  message: { type: String, required: true },
  status: { type: String, enum: ['open', 'resolved'], default: 'open' },
  resolution: String,
});

export const Batch = make('Batch', {
  institute: ref('User', { required: true, index: true }),
  name: { type: String, required: true },
  description: String,
});
// A student's results are visible to the institute only after the student accepts.
export const BatchStudent = make('BatchStudent', {
  batch: ref('Batch', { required: true }),
  institute: ref('User', { required: true }),
  email: { type: String, required: true, lowercase: true },
  name: String,
  status: { type: String, enum: ['invited', 'accepted', 'declined'], default: 'invited' },
  student: ref('User'),
}, [[{ batch: 1, email: 1 }, { unique: true }]]);
export const Assignment = make('Assignment', {
  batch: ref('Batch', { required: true, index: true }),
  institute: ref('User', { required: true }),
  assessment: ref('Assessment'),
  projectTitle: String,
  projectBrief: String,
  targetScore: { type: Number, default: 60 },
  dueDate: Date,
});

export const Job = make('Job', {
  recruiter: ref('User', { required: true, index: true }),
  title: { type: String, required: true },
  description: String,
  location: String,
  minExperience: { type: Number, default: 0 },
  requirements: [{ _id: false, skill: ref('Skill'), minScore: Number }],
  status: { type: String, enum: ['open', 'closed'], default: 'open' },
});
export const JobApplication = make('JobApplication', {
  job: ref('Job', { required: true }),
  candidate: ref('User', { required: true }),
  status: { type: String, enum: ['applied', 'reviewing', 'interview', 'offered', 'rejected'], default: 'applied' },
}, [[{ job: 1, candidate: 1 }, { unique: true }]]);
export const Shortlist = make('Shortlist', {
  recruiter: ref('User', { required: true }),
  candidate: ref('User', { required: true }),
  job: ref('Job'),
  stage: { type: String, enum: ['shortlisted', 'interviewing', 'offered', 'hired', 'rejected'], default: 'shortlisted' },
  notes: String,
}, [[{ recruiter: 1, candidate: 1 }, { unique: true }]]);
export const Invitation = make('Invitation', {
  recruiter: ref('User', { required: true }),
  candidate: ref('User', { required: true }),
  job: ref('Job'),
  message: String,
  proposedAt: Date,
  status: { type: String, enum: ['sent', 'accepted', 'declined'], default: 'sent' },
});

export const Notification = make('Notification', {
  user: ref('User', { required: true, index: true }),
  message: String,
  link: String,
  read: { type: Boolean, default: false },
});
export const AuditLog = make('AuditLog', {
  actor: ref('User'),
  action: String,
  target: String,
  detail: Schema.Types.Mixed,
});

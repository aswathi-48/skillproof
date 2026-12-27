import mongoose from 'mongoose';
import { config } from './config.js';
import { app } from './app.js';

await mongoose.connect(config.mongoUri);
app.listen(config.port, () => console.log(`SkillProof API on http://localhost:${config.port}/api/v1`));

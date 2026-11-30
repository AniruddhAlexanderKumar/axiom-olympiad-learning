import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.NODE_ENV = 'test';
process.env.CONTENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../content');

const { loadContent } = await import('../src/content.js');
const content = await loadContent();
const { gradeChallenge } = await import('../src/grade.js');

describe('content integrity', () => {
  it('never marks a missing or junk answer as correct', () => {
    const junk = [undefined, {}, { optionId: 'zzz', value: null, values: ['zzz'], order: [], pairs: {}, lineId: 'x', fixId: 'y' }];
    for (const lesson of content.lessons.values()) {
      for (const challenge of lesson.challenges) {
        if (challenge.type === 'frq') continue;
        for (const answer of junk) {
          assert.equal(gradeChallenge(challenge, answer)?.correct, false, `${lesson.id}/${challenge.id} accepted ${JSON.stringify(answer)}`);
        }
      }
    }
  });

  it('references only lessons and problems that exist', () => {
    for (const track of content.learnTracks) {
      for (const skill of track.skills) {
        for (const lessonId of skill.lessons) assert.ok(content.lessons.has(lessonId), `missing lesson ${lessonId}`);
      }
    }
    for (const contest of content.contests) {
      for (const id of contest.problemIds) assert.ok(content.problems.has(id), `contest ${contest.id}: missing ${id}`);
    }
    for (const track of content.competeTracks) {
      for (const tier of track.tiers) {
        for (const topic of tier.topics) {
          for (const id of topic.problemIds) assert.ok(content.problems.has(id), `topic ${topic.id}: missing ${id}`);
        }
      }
    }
  });

  it('gives every skill a core, practice and challenge lesson plus a tip sheet', () => {
    for (const track of content.learnTracks) {
      for (const skill of track.skills) {
        assert.equal(skill.lessons.length, 3, `${skill.id} should have three lessons`);
        assert.ok((skill.guide?.tips.length ?? 0) >= 3, `${skill.id} needs tips`);
        assert.ok((skill.guide?.mistakes.length ?? 0) >= 2, `${skill.id} needs common mistakes`);
        for (const lessonId of skill.lessons) {
          const lesson = content.lessons.get(lessonId);
          assert.equal(lesson?.skillId, skill.id, `${lessonId} belongs to ${skill.id}`);
          assert.ok((lesson?.challenges.length ?? 0) >= 5, `${lessonId} needs at least five questions`);
        }
      }
    }
  });

  it('has an answer key that matches every question', () => {
    const challenges = [
      ...[...content.lessons.values()].flatMap((lesson) => lesson.challenges),
      ...content.competeTracks.flatMap((track) => track.tiers.flatMap((tier) => tier.topics.flatMap((topic) => topic.lesson.checks))),
    ];
    const ids = new Set<string>();
    for (const challenge of challenges) {
      assert.ok(!ids.has(challenge.id), `duplicate challenge id ${challenge.id}`);
      ids.add(challenge.id);
      assert.ok(challenge.explanation?.trim(), `${challenge.id} needs an explanation`);
      switch (challenge.type) {
        case 'mcq':
          assert.ok(challenge.options.some((option) => option.id === challenge.answer), `${challenge.id}: bad answer`);
          break;
        case 'order':
          assert.equal(challenge.answer.length, challenge.lines.length, `${challenge.id}: order length`);
          for (const id of challenge.answer) assert.ok(challenge.lines.some((line) => line.id === id), `${challenge.id}: ${id}`);
          break;
        case 'bug':
          assert.ok(challenge.lines.some((line) => line.id === challenge.answer.lineId), `${challenge.id}: bad line`);
          assert.ok(challenge.fixes.some((fix) => fix.id === challenge.answer.fixId), `${challenge.id}: bad fix`);
          break;
        case 'fill-blank':
        case 'word-bank': {
          const blanks = (challenge.template.match(/\{\{\d+\}\}/g) ?? []).length;
          assert.equal(blanks, challenge.blanks.length, `${challenge.id}: blanks vs template`);
          if (challenge.mode === 'wordbank') {
            for (const blank of challenge.blanks) {
              assert.ok(blank.answers.some((answer) => challenge.bank?.includes(answer)), `${challenge.id}: answer not in bank`);
            }
          }
          break;
        }
        case 'match':
          assert.ok(challenge.pairs.length >= 2, `${challenge.id}: needs pairs`);
          break;
        case 'true-false':
          assert.equal(typeof challenge.answer, 'boolean', `${challenge.id}: boolean answer`);
          break;
        case 'frq':
          assert.ok(challenge.tests.length > 0, `${challenge.id}: needs tests`);
          assert.ok(challenge.starterCode.python !== undefined, `${challenge.id}: needs Python starter code`);
          break;
      }
    }
  });

  it('gives every problem hidden tests and every placement question a valid answer', () => {
    for (const problem of content.problems.values()) {
      assert.ok(problem.tests.length >= 3, `${problem.id}: needs at least three tests`);
      assert.ok(problem.points > 0, `${problem.id}: needs points`);
    }
    for (const question of content.placement) {
      assert.ok(question.options.some((option) => option.id === question.answer), `${question.id}: bad answer`);
    }
  });
});

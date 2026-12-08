const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Task = require('../models/Task');
const Timetable = require('../models/Timetable');
const Exam = require('../models/Exam');
const Subject = require('../models/Subject');
const StudySession = require('../models/StudySession');

const router = express.Router();
router.use(auth);

const resources = {
  tasks: { model: Task, fields: ['title', 'subject', 'description', 'date', 'startTime', 'endTime', 'priority', 'completed'] },
  timetable: { model: Timetable, fields: ['subject', 'date', 'startTime', 'endTime', 'notes'] },
  exams: { model: Exam, fields: ['name', 'subject', 'date', 'time', 'location'] },
  subjects: { model: Subject, fields: ['name', 'color'] },
  sessions: { model: StudySession, fields: ['subject', 'date', 'durationMinutes'] }
};

function validId(id) {
  return mongoose.isValidObjectId(id);
}

function pickFields(body, fields) {
  return fields.reduce((result, field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) result[field] = body[field];
    return result;
  }, {});
}

function isValidTimeRange(data) {
  if (!data.startTime || !data.endTime) return true;
  return /^\d{2}:\d{2}$/.test(data.startTime) &&
    /^\d{2}:\d{2}$/.test(data.endTime) && data.endTime > data.startTime;
}

router.get('/summary', async (req, res, next) => {
  try {
    const user = req.userId;
    const [tasks, exams, sessions, subjects, timetable] = await Promise.all([
      Task.find({ user }).sort({ date: 1 }),
      Exam.find({ user, date: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) } }).sort({ date: 1 }).limit(5),
      StudySession.find({ user }).sort({ date: -1 }).limit(500),
      Subject.find({ user }).sort({ name: 1 }),
      Timetable.find({ user }).sort({ date: 1 }).limit(200)
    ]);

    const completed = tasks.filter((task) => task.completed).length;
    const subjectProgress = subjects.map((subject) => {
      const related = tasks.filter((task) => task.subject.toLowerCase() === subject.name.toLowerCase());
      const done = related.filter((task) => task.completed).length;
      return { name: subject.name, color: subject.color, total: related.length, completed: done,
        percent: related.length ? Math.round((done / related.length) * 100) : 0 };
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    const dailyHours = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(weekStart);
      day.setDate(weekStart.getDate() + index);
      const minutes = sessions.filter((session) => {
        const date = new Date(session.date);
        return date >= day && date < new Date(day.getTime() + 86400000);
      }).reduce((sum, session) => sum + session.durationMinutes, 0);
      return { date: day.toISOString().slice(0, 10), hours: Math.round(minutes / 6) / 10 };
    });

    res.json({
      totalTasks: tasks.length,
      completedTasks: completed,
      pendingTasks: tasks.length - completed,
      progress: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
      upcomingExams: exams,
      totalStudyHours: Math.round(sessions.reduce((sum, session) => sum + session.durationMinutes, 0) / 6) / 10,
      subjectProgress,
      dailyHours,
      tasks,
      timetable
    });
  } catch (error) {
    next(error);
  }
});

Object.entries(resources).forEach(([path, resource]) => {
  router.get(`/${path}`, async (req, res, next) => {
    try {
      const records = await resource.model.find({ user: req.userId }).sort({ date: 1, createdAt: -1 });
      res.json(records);
    } catch (error) { next(error); }
  });

  router.post(`/${path}`, async (req, res, next) => {
    try {
      const values = pickFields(req.body, resource.fields);
      if (['tasks', 'timetable'].includes(path) && !isValidTimeRange(values)) {
        return res.status(400).json({ message: 'End time must be later than start time.' });
      }
      const record = await resource.model.create({ ...values, user: req.userId });
      res.status(201).json(record);
    } catch (error) { next(error); }
  });

  router.put(`/${path}/:id`, async (req, res, next) => {
    try {
      if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid record ID.' });
      const values = pickFields(req.body, resource.fields);
      if (['tasks', 'timetable'].includes(path) && !isValidTimeRange(values)) {
        return res.status(400).json({ message: 'End time must be later than start time.' });
      }
      const record = await resource.model.findOneAndUpdate(
        { _id: req.params.id, user: req.userId }, values, { new: true, runValidators: true }
      );
      if (!record) return res.status(404).json({ message: 'Record not found.' });
      res.json(record);
    } catch (error) { next(error); }
  });

  router.delete(`/${path}/:id`, async (req, res, next) => {
    try {
      if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid record ID.' });
      const record = await resource.model.findOneAndDelete({ _id: req.params.id, user: req.userId });
      if (!record) return res.status(404).json({ message: 'Record not found.' });
      res.json({ message: 'Record deleted.' });
    } catch (error) { next(error); }
  });
});

module.exports = router;

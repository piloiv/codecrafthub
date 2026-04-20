// CodeCraftHub - Simple REST API for managing learning courses
// Requirements implemented in this file:
// - Express REST API with full CRUD for courses
// - Data stored in a JSON file named "courses.json"
// - Endpoints under /api/courses
// - Each course: id (auto-generated), name, description, target_date, status, created_at
// - Validation for required fields, date format, and status values
// - Automatic creation of courses.json if it doesn't exist
// - Server runs on port 5000
// - Beginner-friendly comments throughout

const express = require('express');
const app = express();
const PORT = 5000;

// File system and path utilities
const path = require('path');
const fs = require('fs').promises;

// Data file path (same directory as this app.js)
const DATA_FILE = path.join(__dirname, 'courses.json');

// Allowed status values
const STATUS_OPTIONS = ['Not Started', 'In Progress', 'Completed'];

/* 
  1) Ensure the data file exists.
     If it doesn't exist yet, create it with an empty array [].
*/
async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE); // throws if not exists
  } catch (err) {
    // Create directory (if needed) and initialize with []
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true }).catch(() => {});
    await fs.writeFile(DATA_FILE, '[]', 'utf8');
  }
}

/* 
  2) Read all courses from the JSON file.
     Returns an array. If the file is missing, create it and return [].
*/
async function readCourses() {
  try {
    const data = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === 'ENOENT') {
      await ensureDataFile();
      return [];
    } else {
      console.error('Error reading courses:', err);
      throw err; // Propagate to be handled by route error handlers
    }
  }
}

/* 
  3) Write the entire courses array back to the JSON file.
*/
async function writeCourses(courses) {
  await fs.writeFile(DATA_FILE, JSON.stringify(courses, null, 2), 'utf8');
}

/* 
  4) Validate the target_date field (format YYYY-MM-DD) and that it's a real date.
*/
function isValidDate(value) {
  if (typeof value !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const year = parseInt(value.substring(0, 4), 10);
  const month = parseInt(value.substring(5, 7), 10);
  const day = parseInt(value.substring(8, 10), 10);

  const d = new Date(value);
  return (
    d.getFullYear() === year &&
    (d.getMonth() + 1) === month &&
    d.getDate() === day
  );
}

/* 
  5) Validate status value against allowed options.
*/
function isValidStatus(status) {
  return STATUS_OPTIONS.includes(status);
}

/* 
  6) Compute the next incremental id based on existing courses.
*/
function nextId(courses) {
  const max = courses.reduce((m, c) => Math.max(m, c.id || 0), 0);
  return max + 1;
}

// Middleware: parse JSON bodies
app.use(express.json());

// Serve static files (like index.html) from the current directory
app.use(express.static(path.join(__dirname)));

// Route for the root path to serve the dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Create a router for API endpoints
const router = express.Router();

/*
  POST /api/courses
  Create a new course.
  Required body: { name, description, target_date, status }
*/
router.post('/courses', async (req, res) => {
  const { name, description, target_date, status } = req.body;

  // Validate required fields
  if (!name || !description || !target_date || !status) {
    return res.status(400).json({
      error: 'Missing required fields: name, description, target_date, status',
    });
  }

  // Validate date and status
  if (!isValidDate(target_date)) {
    return res.status(400).json({
      error: 'target_date must be in YYYY-MM-DD format and be a valid date',
    });
  }

  if (!isValidStatus(status)) {
    return res.status(400).json({
      error: 'Invalid status. Allowed: Not Started, In Progress, Completed',
    });
  }

  try {
    const courses = await readCourses().catch(() => []);
    const newCourse = {
      id: nextId(courses),
      name,
      description,
      target_date,
      status,
      created_at: new Date().toISOString(),
    };
    courses.push(newCourse);
    await writeCourses(courses);
    return res.status(201).json(newCourse);
  } catch (err) {
    console.error('Error creating course:', err);
    return res.status(500).json({ error: 'Failed to create course due to server error' });
  }
});

/*
  GET /api/courses
  Get all courses
*/
router.get('/courses', async (req, res) => {
  try {
    const courses = await readCourses();
    res.json(courses);
  } catch (err) {
    console.error('Error reading courses:', err);
    res.status(500).json({ error: 'Failed to read courses' });
  }
});

/*
  GET /api/courses/stats
  Get course statistics
*/
router.get('/courses/stats', async (req, res) => {
  try {
    const courses = await readCourses();
    const totals = {
      total: courses.length,
      status: {
        'Not Started': 0,
        'In Progress': 0,
        'Completed': 0,
      },
    };

    for (const course of courses) {
      if (totals.status.hasOwnProperty(course.status)) {
        totals.status[course.status] += 1;
      }
    }

    res.json(totals);
  } catch (err) {
    console.error('Error reading course stats:', err);
    res.status(500).json({ error: 'Failed to read course statistics' });
  }
});

/*
  GET /api/courses/:id
  Get a specific course by id
*/
router.get('/courses/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid course id' });
  }

  try {
    const courses = await readCourses();
    const course = courses.find(c => c.id === id);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }
    res.json(course);
  } catch (err) {
    console.error('Error retrieving course:', err);
    res.status(500).json({ error: 'Failed to retrieve course' });
  }
});

/*
  PUT /api/courses/:id
  Update a course completely (all fields required)
  Body: { name, description, target_date, status }
*/
router.put('/courses/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid course id' });
  }

  const { name, description, target_date, status } = req.body;

  // Require all fields for full update
  if (!name || !description || !target_date || !status) {
    return res.status(400).json({ error: 'Missing required fields for update: name, description, target_date, status' });
  }

  if (!isValidDate(target_date)) {
    return res.status(400).json({ error: 'target_date must be in YYYY-MM-DD format and be a valid date' });
  }

  if (!isValidStatus(status)) {
    return res.status(400).json({ error: 'Invalid status. Allowed: Not Started, In Progress, Completed' });
  }

  try {
    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Course not found' });

    // Preserve created_at
    const createdAt = courses[idx].created_at;
    courses[idx] = { id, name, description, target_date, status, created_at: createdAt };

    await writeCourses(courses);
    res.json(courses[idx]);
  } catch (err) {
    console.error('Error updating course:', err);
    res.status(500).json({ error: 'Failed to update course' });
  }
});

/*
  Optional: Update by body (PUT /api/courses)
  Body: { id, name, description, target_date, status }
  This supports updating by id provided in the body (not strictly required by your spec but useful).
*/
router.put('/courses', async (req, res) => {
  const { id, name, description, target_date, status } = req.body;

  if (id === undefined) {
    return res.status(400).json({ error: 'Missing required field: id' });
  }
  const numericId = Number(id);
  if (Number.isNaN(numericId) || numericId <= 0) {
    return res.status(400).json({ error: 'Invalid course id' });
  }

  // Require all other fields for full update
  if (!name || !description || !target_date || !status) {
    return res.status(400).json({ error: 'Missing required fields for update: name, description, target_date, status' });
  }

  if (!isValidDate(target_date)) {
    return res.status(400).json({ error: 'target_date must be in YYYY-MM-DD format and be a valid date' });
  }

  if (!isValidStatus(status)) {
    return res.status(400).json({ error: 'Invalid status. Allowed: Not Started, In Progress, Completed' });
  }

  try {
    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === numericId);
    if (idx === -1) return res.status(404).json({ error: 'Course not found' });

    // Preserve created_at
    const createdAt = courses[idx].created_at;
    courses[idx] = { id: numericId, name, description, target_date, status, created_at: createdAt };

    await writeCourses(courses);
    res.json(courses[idx]);
  } catch (err) {
    console.error('Error updating course:', err);
    res.status(500).json({ error: 'Failed to update course' });
  }
});

/*
  DELETE /api/courses/:id
  Delete a course by id
*/
router.delete('/courses/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid course id' });
  }

  try {
    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Course not found' });

    courses.splice(idx, 1);
    await writeCourses(courses);
    res.status(204).end(); // No content
  } catch (err) {
    console.error('Error deleting course:', err);
    res.status(500).json({ error: 'Failed to delete course' });
  }
});

/*
  Optional: Delete by body (DELETE /api/courses)
  Body: { id }
*/
router.delete('/courses', async (req, res) => {
  const { id } = req.body;
  const numericId = Number(id);
  if (Number.isNaN(numericId) || numericId <= 0) {
    return res.status(400).json({ error: 'Invalid or missing id in request body' });
  }

  try {
    const courses = await readCourses();
    const idx = courses.findIndex(c => c.id === numericId);
    if (idx === -1) return res.status(404).json({ error: 'Course not found' });

    courses.splice(idx, 1);
    await writeCourses(courses);
    res.status(204).end();
  } catch (err) {
    console.error('Error deleting course:', err);
    res.status(500).json({ error: 'Failed to delete course' });
  }
});

// Mount API router under /api
app.use('/api', router);

// Initialize data file and start server
(async function init() {
  try {
    await ensureDataFile();

    // Optional sanity check: ensure valid JSON in file; reset if invalid
    try {
      const data = await fs.readFile(DATA_FILE, 'utf8');
      JSON.parse(data);
    } catch {
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
    }

    app.listen(PORT, () => {
      console.log(`CodeCraftHub API is running on http://localhost:${PORT}`);
      console.log('Endpoints:');
      console.log('POST   /api/courses');
      console.log('GET    /api/courses');
      console.log('GET    /api/courses/:id');
      console.log('PUT    /api/courses/:id');
      console.log('PUT    /api/courses     (update by body with id)');
      console.log('DELETE /api/courses/:id');
      console.log('DELETE /api/courses   (delete by body with id)');
    });
  } catch (err) {
    console.error('Failed to initialize server:', err);
    process.exit(1);
  }
})();
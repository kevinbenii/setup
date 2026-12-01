require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const Joi = require("joi");
const multer = require("multer");

const app = express();
const PORT = process.env.PORT || 3000;

// Let the React site read the data
app.use(cors());

// Read JSON sent to the server
app.use(express.json());

// Images and pages in the public folder
app.use(express.static("public"));

// Save uploaded images in public/images (time added so names never clash)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "./public/images/");
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + "-" + file.originalname.replace(/\s+/g, "-"));
  },
});

const upload = multer({ storage: storage });

// Connect to the K·AI database (connection string is in .env)
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("Connected to mongodb...");
    addStarterTools();
  })
  .catch((err) => console.error("could not connect to mongodb...", err));

// What a tool looks like in the database (every tool has a picture)
const toolSchema = new mongoose.Schema({
  name: String,
  category: String,
  description: String,
  price: String,
  platform: String,
  link: String,
  img_name: String
});

// Tool model (saved in the "tools" collection)
const Tool = mongoose.model("Tool", toolSchema);

// Starter K·AI tools (their pictures are in public/images)
const starterTools = [
  {
    name: "Study",
    category: "Education and Research",
    description: "Turns notes into a study guide.",
    price: "Free to try",
    platform: "Web",
    link: "/study",
    img_name: "images/study.png"
  },
  {
    name: "Code Fixer",
    category: "Coding and Technology",
    description: "Checks your code.",
    price: "Free to try",
    platform: "Web",
    link: "/codefixer",
    img_name: "images/codefixer.png"
  },
  {
    name: "Task",
    category: "Business and Productivity",
    description: "Creates and organizes daily tasks.",
    price: "Free to try",
    platform: "Web",
    link: "/task",
    img_name: "images/task.jpg"
  },
  {
    name: "Write",
    category: "Writing and Creativity",
    description: "Helps you write.",
    price: "Free to try",
    platform: "Web",
    link: "/write",
    img_name: "images/write.png"
  },
  {
    name: "Practice",
    category: "Education and Research",
    description: "Makes quizzes for you.",
    price: "Free to try",
    platform: "Web",
    link: "/education",
    img_name: "images/practice.jpg"
  },
  {
    name: "Debugger",
    category: "Coding and Technology",
    description: "Finds bugs in your code.",
    price: "Free to try",
    platform: "Web",
    link: "/coding",
    img_name: "images/debugger.png"
  },
  {
    name: "Report",
    category: "Business and Productivity",
    description: "Writes reports for you.",
    price: "Free to try",
    platform: "Web",
    link: "/business",
    img_name: "images/report.png"
  },
  {
    name: "Creation",
    category: "Writing and Creativity",
    description: "Generates images and videos for you.",
    price: "Free to try",
    platform: "Web",
    link: "/writing",
    img_name: "images/creation.jpg"
  }
];

// Put the starter tools in the database the first time only
const addStarterTools = async () => {
  try {
    const count = await Tool.countDocuments();
    if (count === 0) {
      await Tool.insertMany(starterTools);
      console.log("Added the starter tools...");
    }
  } catch (err) {
    console.error("could not add the starter tools...", err.message);
  }
};

app.get("/api/hello", (req, res) => {
  res.json({ message: "Hello World", project: "K-AI" });
});

// All tools (from the database)
app.get("/api/tools", async (req, res) => {
  try {
    const tools = await Tool.find();
    res.send(tools);
  } catch (err) {
    res.status(500).send("Sorry, the tools could not be loaded.");
  }
});

// Category page for each category
const categoryLinks = {
  "Education and Research": "/education",
  "Coding and Technology": "/coding",
  "Business and Productivity": "/business",
  "Writing and Creativity": "/writing"
};

// Add a new tool (saved in the database)
app.post("/api/tools", upload.single("img"), async (req, res) => {
  const result = validateTool(req.body);

  if (result.error) {
    res.status(400).send(result.error.details[0].message);
    return;
  }

  if (!req.file) {
    res.status(400).send("Please choose an image for the tool.");
    return;
  }

  const tool = new Tool({
    name: req.body.name.trim(),
    category: req.body.category,
    description: req.body.description.trim(),
    price: req.body.price.trim(),
    platform: req.body.platform.trim(),
    link: categoryLinks[req.body.category],
    img_name: "images/" + req.file.filename
  });

  try {
    const newTool = await tool.save();
    res.status(200).send(newTool);
  } catch (err) {
    res.status(500).send("Sorry, the tool could not be saved.");
  }
});

// Edit a tool in the database (new image is optional)
app.put("/api/tools/:id", upload.single("img"), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).send("The tool with that id was not found.");
    return;
  }

  const result = validateTool(req.body);

  if (result.error) {
    res.status(400).send(result.error.details[0].message);
    return;
  }

  const fieldsToUpdate = {
    name: req.body.name.trim(),
    category: req.body.category,
    description: req.body.description.trim(),
    price: req.body.price.trim(),
    platform: req.body.platform.trim(),
    link: categoryLinks[req.body.category]
  };

  // Only change the picture if a new one was sent
  if (req.file) {
    fieldsToUpdate.img_name = "images/" + req.file.filename;
  }

  try {
    // new: true sends back the tool after the changes
    const tool = await Tool.findByIdAndUpdate(req.params.id, fieldsToUpdate, { new: true });

    if (!tool) {
      res.status(404).send("The tool with that id was not found.");
      return;
    }

    res.status(200).send(tool);
  } catch (err) {
    res.status(500).send("Sorry, the tool could not be updated.");
  }
});

// Delete a tool from the database
app.delete("/api/tools/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).send("The tool with that id was not found.");
    return;
  }

  try {
    const tool = await Tool.findByIdAndDelete(req.params.id);

    if (!tool) {
      res.status(404).send("The tool with that id was not found.");
      return;
    }

    res.status(200).send(tool);
  } catch (err) {
    res.status(500).send("Sorry, the tool could not be deleted.");
  }
});

// Rules for a tool (the React form uses the same rules)
const validateTool = (tool) => {
  const schema = Joi.object({
    _id: Joi.allow(""),
    name: Joi.string().trim().min(2).max(30).required(),
    category: Joi.string().valid(...Object.keys(categoryLinks)).required(),
    description: Joi.string().trim().min(5).max(120).required(),
    price: Joi.string().trim().min(2).max(30).required(),
    platform: Joi.string().trim().min(2).max(30).required()
  });

  return schema.validate(tool);
};

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

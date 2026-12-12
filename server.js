require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";
const uploadDir = path.join(__dirname, "public", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });

const db = new Database(path.join(__dirname, "data", "srishti.db"));
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS admins (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, category TEXT NOT NULL,
 description TEXT DEFAULT '', specs TEXT DEFAULT '', image TEXT DEFAULT '', active INTEGER DEFAULT 1,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS gallery (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT DEFAULT '', image TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS videos (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, url TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reviews (
 id INTEGER PRIMARY KEY AUTOINCREMENT, customer TEXT NOT NULL, message TEXT NOT NULL, rating INTEGER DEFAULT 5,
 approved INTEGER DEFAULT 0, created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS enquiries (
 id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, product TEXT DEFAULT '',
 message TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);
const defaults = {
 company: "Srishti Fibre Manufacturing",
 tagline: "Weaving Strength · Threading Quality · Crafting Future",
 phone1: "9319277061", phone2: "8433491339",
 email: "srishtifibre@gmail.com",
 address: "Joli Road, 3 KM, Bheda, Muzaffarnagar, Uttar Pradesh – 251314, India",
 whatsapp: "919319277061"
};
const insertSetting = db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)");
Object.entries(defaults).forEach(([k,v]) => insertSetting.run(k,v));

const countAdmins = db.prepare("SELECT COUNT(*) n FROM admins").get().n;
if (!countAdmins && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const hash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12);
  db.prepare("INSERT INTO admins(name,email,password_hash,role) VALUES(?,?,?,'superadmin')")
    .run(process.env.ADMIN_NAME || "Website Owner", process.env.ADMIN_EMAIL.toLowerCase(), hash);
  console.log("Initial Super Admin created from environment variables.");
}

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.db", dir: path.join(__dirname, "data") }),
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: isProd, maxAge: 1000*60*60*8 }
}));
app.use(express.static(path.join(__dirname, "public")));

const loginLimiter = rateLimit({ windowMs: 15*60*1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const auth = (req,res,next) => req.session.admin ? next() : res.status(401).json({error:"Please log in."});
const roles = (...allowed) => (req,res,next) => {
  if (!req.session.admin) return res.status(401).json({error:"Please log in."});
  if (!allowed.includes(req.session.admin.role)) return res.status(403).json({error:"You do not have permission."});
  next();
};
const safeAdmin = a => ({id:a.id,name:a.name,email:a.email,role:a.role});
const settingsObject = () => Object.fromEntries(db.prepare("SELECT key,value FROM settings").all().map(x=>[x.key,x.value]));

app.get("/api/site", (req,res) => {
  res.json({
    settings: settingsObject(),
    products: db.prepare("SELECT id,name,category,description,specs,image FROM products WHERE active=1 ORDER BY id DESC").all(),
    gallery: db.prepare("SELECT id,title,image FROM gallery ORDER BY id DESC").all(),
    videos: db.prepare("SELECT id,title,url FROM videos ORDER BY id DESC").all(),
    reviews: db.prepare("SELECT id,customer,message,rating FROM reviews WHERE approved=1 ORDER BY id DESC").all()
  });
});
app.post("/api/enquiries", (req,res) => {
  const {name,phone,product,message} = req.body || {};
  if (!name || !phone) return res.status(400).json({error:"Name and phone are required."});
  db.prepare("INSERT INTO enquiries(name,phone,product,message) VALUES(?,?,?,?)")
    .run(String(name).slice(0,100),String(phone).slice(0,25),String(product||"").slice(0,120),String(message||"").slice(0,1500));
  res.json({ok:true});
});
app.post("/api/login", loginLimiter, (req,res) => {
  const email = String(req.body.email||"").toLowerCase().trim();
  const password = String(req.body.password||"");
  const admin = db.prepare("SELECT * FROM admins WHERE email=?").get(email);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) return res.status(401).json({error:"Email or password is incorrect."});
  req.session.regenerate(err => {
    if (err) return res.status(500).json({error:"Could not start session."});
    req.session.admin = safeAdmin(admin);
    res.json({ok:true,admin:req.session.admin});
  });
});
app.post("/api/logout", auth, (req,res) => req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me", (req,res) => res.json({admin:req.session.admin||null}));

const storage = multer.diskStorage({
  destination: (_,__,cb)=>cb(null,uploadDir),
  filename: (_,file,cb)=>cb(null,Date.now()+"-"+Math.random().toString(36).slice(2,9)+path.extname(file.originalname).toLowerCase())
});
const upload = multer({
  storage, limits:{fileSize:5*1024*1024},
  fileFilter: (_,file,cb)=>cb(null,["image/jpeg","image/png","image/webp"].includes(file.mimetype))
});
app.post("/api/upload", auth, upload.single("image"), (req,res)=>{
  if (!req.file) return res.status(400).json({error:"Choose a JPG, PNG or WebP image (max 5 MB)."});
  res.json({image:"/uploads/"+req.file.filename});
});

app.get("/api/admin/summary", auth, (req,res)=>res.json({
  products:db.prepare("SELECT COUNT(*) n FROM products").get().n,
  gallery:db.prepare("SELECT COUNT(*) n FROM gallery").get().n,
  videos:db.prepare("SELECT COUNT(*) n FROM videos").get().n,
  enquiries:db.prepare("SELECT COUNT(*) n FROM enquiries").get().n
}));
app.get("/api/admin/products", auth, (req,res)=>res.json(db.prepare("SELECT * FROM products ORDER BY id DESC").all()));
app.post("/api/admin/products", roles("superadmin","admin"), (req,res)=>{
  const {id,name,category,description,specs,image,active}=req.body||{};
  if(!name||!category) return res.status(400).json({error:"Product name and category are required."});
  if(id) db.prepare("UPDATE products SET name=?,category=?,description=?,specs=?,image=?,active=? WHERE id=?")
    .run(name,category,description||"",specs||"",image||"",active===false?0:1,Number(id));
  else db.prepare("INSERT INTO products(name,category,description,specs,image,active) VALUES(?,?,?,?,?,?)")
    .run(name,category,description||"",specs||"",image||"",active===false?0:1);
  res.json({ok:true});
});
app.delete("/api/admin/products/:id", roles("superadmin","admin"), (req,res)=>{
  db.prepare("DELETE FROM products WHERE id=?").run(Number(req.params.id)); res.json({ok:true});
});
app.get("/api/admin/settings", auth, (_,res)=>res.json(settingsObject()));
app.put("/api/admin/settings", roles("superadmin"), (req,res)=>{
  const stmt=db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
  Object.entries(req.body||{}).forEach(([k,v])=>{ if(typeof v==="string" && k in defaults) stmt.run(k,v.slice(0,500)); });
  res.json({ok:true});
});
app.get("/api/admin/gallery", auth, (_,res)=>res.json(db.prepare("SELECT * FROM gallery ORDER BY id DESC").all()));
app.post("/api/admin/gallery", roles("superadmin","admin","editor"), (req,res)=>{
  if(!req.body.image) return res.status(400).json({error:"Upload an image first."});
  db.prepare("INSERT INTO gallery(title,image) VALUES(?,?)").run(req.body.title||"",req.body.image);res.json({ok:true});
});
app.delete("/api/admin/gallery/:id", roles("superadmin","admin"), (req,res)=>{db.prepare("DELETE FROM gallery WHERE id=?").run(Number(req.params.id));res.json({ok:true});});
app.get("/api/admin/videos", auth, (_,res)=>res.json(db.prepare("SELECT * FROM videos ORDER BY id DESC").all()));
app.post("/api/admin/videos", roles("superadmin","admin","editor"), (req,res)=>{
  const {title,url}=req.body||{}; if(!title||!/^https?:\/\//i.test(url||"")) return res.status(400).json({error:"Enter a title and valid video URL."});
  db.prepare("INSERT INTO videos(title,url) VALUES(?,?)").run(title,url);res.json({ok:true});
});
app.delete("/api/admin/videos/:id", roles("superadmin","admin"), (req,res)=>{db.prepare("DELETE FROM videos WHERE id=?").run(Number(req.params.id));res.json({ok:true});});
app.get("/api/admin/reviews", auth, (_,res)=>res.json(db.prepare("SELECT * FROM reviews ORDER BY id DESC").all()));
app.post("/api/admin/reviews", roles("superadmin","admin","editor"), (req,res)=>{
  const {customer,message,rating}=req.body||{}; if(!customer||!message) return res.status(400).json({error:"Customer and review are required."});
  db.prepare("INSERT INTO reviews(customer,message,rating,approved) VALUES(?,?,?,0)").run(customer,message,Math.min(5,Math.max(1,Number(rating)||5)));res.json({ok:true});
});
app.patch("/api/admin/reviews/:id", roles("superadmin","admin"), (req,res)=>{db.prepare("UPDATE reviews SET approved=? WHERE id=?").run(req.body.approved?1:0,Number(req.params.id));res.json({ok:true});});
app.delete("/api/admin/reviews/:id", roles("superadmin","admin"), (req,res)=>{db.prepare("DELETE FROM reviews WHERE id=?").run(Number(req.params.id));res.json({ok:true});});
app.get("/api/admin/enquiries", auth, (_,res)=>res.json(db.prepare("SELECT * FROM enquiries ORDER BY id DESC").all()));
app.get("/api/admin/admins", roles("superadmin"), (_,res)=>res.json(db.prepare("SELECT id,name,email,role,created_at FROM admins ORDER BY id").all()));
app.post("/api/admin/admins", roles("superadmin"), (req,res)=>{
  const {name,email,password,role}=req.body||{};
  if(!name||!email||!password||password.length<12||!["admin","editor"].includes(role)) return res.status(400).json({error:"Provide name, email, a 12+ character password, and admin/editor role."});
  try { db.prepare("INSERT INTO admins(name,email,password_hash,role) VALUES(?,?,?,?)").run(name,email.toLowerCase(),bcrypt.hashSync(password,12),role);res.json({ok:true});}
  catch(e){res.status(400).json({error:"That email may already be in use."});}
});
app.delete("/api/admin/admins/:id", roles("superadmin"), (req,res)=>{
  if(Number(req.params.id)===req.session.admin.id) return res.status(400).json({error:"You cannot remove your own account."});
  db.prepare("DELETE FROM admins WHERE id=? AND role!='superadmin'").run(Number(req.params.id));res.json({ok:true});
});
app.post("/api/admin/change-password", auth, (req,res)=>{
  const {currentPassword,newPassword}=req.body||{};
  if(!newPassword||newPassword.length<12) return res.status(400).json({error:"New password must be at least 12 characters."});
  const row=db.prepare("SELECT password_hash FROM admins WHERE id=?").get(req.session.admin.id);
  if(!row||!bcrypt.compareSync(currentPassword||"",row.password_hash)) return res.status(400).json({error:"Current password is incorrect."});
  db.prepare("UPDATE admins SET password_hash=? WHERE id=?").run(bcrypt.hashSync(newPassword,12),req.session.admin.id);
  res.json({ok:true});
});

app.get("/admin", (_,res)=>res.sendFile(path.join(__dirname,"public","admin.html")));
app.get("/", (_,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`Srishti Fibre website running at http://localhost:${PORT}`));
 

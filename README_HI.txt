SRISHTI FIBRE MANUFACTURING — WEBSITE + ADMIN PANEL
====================================================

इस ZIP में क्या है?
- Responsive public website
- Logo के अनुरूप White + Blush Pink + Rose Pink theme
- Products Manager: Add / Edit / Delete
- Photo Gallery: Upload / Delete
- Video Manager: video URL जोड़ना / हटाना
- Reviews Manager: review जोड़ना, approve करना, delete करना
- Contact Settings: फोन, WhatsApp, ईमेल, पता और tagline
- Enquiries: वेबसाइट के enquiry form से आने वाली enquiries
- Admin Management: Super Admin द्वारा Admin/Editor account बनाना और access revoke करना
- Password change, hashed passwords, login rate limit और SQLite session store

महत्वपूर्ण:
यह source project है, अभी internet पर LIVE नहीं है।
इसे चलाने के लिए Node.js 20+ और hosting/server चाहिए।
Admin panel का पहला Super Admin पहली बार .env में दिए credentials से बनता है।
अपना असली मजबूत password और लंबा random SESSION_SECRET लगाएँ।
.env को कभी public या ZIP में share न करें।

LOCAL SETUP
1. Node.js 20 या नया install करें।
2. इस folder में terminal खोलें।
3. npm install चलाएँ।
4. .env.example की copy बनाकर उसका नाम .env रखें।
5. .env में ADMIN_EMAIL, ADMIN_PASSWORD और SESSION_SECRET बदलें।
   ADMIN_PASSWORD कम से कम 12 characters का रखें।
6. npm start चलाएँ।
7. Website: http://localhost:3000
8. Admin Panel: http://localhost:3000/admin

पहली बार admin account तभी seed होगा जब database में कोई admin मौजूद न हो।
Production hosting पर HTTPS enable करें और NODE_ENV=production रखें।
Database और uploads का नियमित backup लें।

अभी उपलब्ध user-supplied logo शामिल है।
पहले दिए गए product photos इस current build environment में उपलब्ध नहीं थे,
इसलिए Products Manager से असली product photos upload करें।
केवल verified product specifications और genuine customer reviews publish करें।

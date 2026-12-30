# Freewheel Lane: Multi-Page Website

Synent Technologies Web Development Internship, **Task 7 (Advanced level)**

A website for a made-up bicycle repair workshop. Users find a repair, see the price and book a time. They can also order a bicycle. Admins manage bookings, bicycles for sale, orders, people and roles from a separate dashboard.

## How to run

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install.

```
node server.js
```

Then open http://localhost:3000. The login page comes first, with a switch between user and admin. Visitors can still browse the other pages from the menu.

**First admin login:** the first time you start the server, the terminal shows an admin email and password. Write them down. If you lose the password, stop the server and run `node server.js --reset-admin`.

**Admin key:** the terminal also shows a secret admin key once. It is needed to create an admin account, on the admin login page or the dashboard. If you lose it or want a new one, run `node server.js --reset-admin-key`. The old key then stops working.

## Two separate roles

| | User | Admin |
| --- | --- | --- |
| Login page | `login.html` | `admin-login.html` |
| Account made by | Registering, or an admin | Anyone with the admin key |
| Book, change and cancel own visits | Yes | No |
| Update own details and password | Yes | Yes |
| See everyone's bookings | No | Yes |
| Order a bicycle, cancel it until confirmed | Yes | No |
| Add, edit and remove bicycles, set price and stock | No | Yes |
| See all orders and change their status | No | Yes |
| Change repair status | No | Yes |
| Create accounts and assign roles | No | Yes |

## Task requirements

| Requirement | Where it is |
| --- | --- |
| Home, About, Services, Contact | `index.html`, `about.html` and `services.html` in `public/`. Contact and booking are a section of the services page; `/contact.html` goes there |
| Responsive design | "Small screens" section in `public/css/style.css` |
| Navigation between pages | Same menu on every page, with the current page marked |
| Consistent UI | All pages share one stylesheet |

## Other features

Bicycle shop with photos and live stock, tap-the-bicycle home page, 20 services in groups, problem finder, search and filter, smart total, time slots, repair status, account details that fill in the booking form, dark mode, printable slip.

## Files

```
server.js            starts the website and protects private pages
server/api.js        rules for accounts, bookings and roles
server/auth.js       passwords, sessions and the first admin
server/store.js      saves everything in data/db.json and photos in data/photos/
public/              pages, design and browser code
public/js/shop.js    services, prices and dates (used by pages and server)
data/                created on first run, not uploaded to GitHub
```

## How login is kept safe

- Passwords are never saved. Only a salted scrypt hash is.
- The login cookie is `HttpOnly`, so page scripts cannot read it.
- The server checks the role on every request. Hiding a button is not protection.
- Registration always creates a normal user, even if the request asks for admin.
- Every new admin, including a user changed to admin, needs the admin key. Only its hash is saved, and five wrong keys lock it for 5 minutes.
- Five wrong passwords lock that email for 5 minutes.
- Changing someone's role logs them out. Admins cannot change their own role.

## How the bicycle shop works

- The server works out the price, and refuses an order for more than the stock.
- Ordering lowers the stock. Cancelling puts it back.
- An order goes from Ordered to Confirmed, Ready and Delivered, or to Cancelled.
- Six sample bicycles are added on the first run. Admins change them on the dashboard.
- Each bicycle has a description and details such as frame, gears, brakes and weight.
- Each type has its own drawing in `public/img/bikes/`, made for this project. An uploaded photo replaces it.
- Customers pay when they collect the bicycle or when it is delivered. There is no online payment.

## Limits

This is a learning project. Data is kept in one JSON file, so a real shop would need a database. It has no email verification or forgotten-password email. Restarting the server logs everyone out. Putting it online would also need HTTPS. It cannot run on GitHub Pages, because GitHub Pages has no server.

## Credits

Fonts: Barlow and Barlow Condensed (SIL Open Font License). Built with help from Claude, an AI assistant.

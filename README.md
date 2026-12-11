# Piyush’s Cookie Shop

Start with ₹100 and run a cookie shop for 30 days. Pick your batch size, price, and advertising budget. At closing, the receipt shows cookies sold, revenue, expenses, profit, and cash remaining.

## Run locally

From this folder, run:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [127.0.0.1:8000](http://127.0.0.1:8000) in your browser. The game uses plain HTML, CSS, and JavaScript and needs no package installs or build step.

Each cookie costs ₹4 to bake, and unsold cookies are cleared at closing. Demand varies with foot traffic, price, and advertising. Customers arrive at the storefront when you open the shop. Choose **Mute** to silence the register or **Show results** to skip the scene. Game progress and the sound setting save in the current browser.

import { Router, raw } from "express";
import Stripe from "stripe";
import { config } from "../config";
import { query } from "../db/pool";
import { requireAuth } from "../middleware/requireAuth";

const stripe = new Stripe(config.stripeSecretKey);
export const billingRouter = Router();

billingRouter.post("/checkout", requireAuth, async (req, res) => {
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: req.body.priceId, quantity: 1 }],
    success_url: `${config.publicUrl}/billing/done`,
    cancel_url: `${config.publicUrl}/billing`,
    client_reference_id: req.userId,
  });
  res.json({ url: session.url });
});

// Stripe calls this; the signature header proves the event came from Stripe.
billingRouter.post("/webhook", raw({ type: "application/json" }), async (req, res) => {
  const signature = req.headers["stripe-signature"] as string;
  const event = stripe.webhooks.constructEvent(req.body, signature, config.stripeWebhookSecret);
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    await query("UPDATE users SET plan = 'pro' WHERE id = $1", [session.client_reference_id]);
  }
  res.json({ received: true });
});

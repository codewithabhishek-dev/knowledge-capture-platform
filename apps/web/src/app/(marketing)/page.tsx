import type { Metadata } from "next";
import Link from "next/link";
import MarketingNav from "./components/MarketingNav";
import ProductDemo from "./components/ProductDemo";

export const metadata: Metadata = {
  title: "Knowledge Capture — Save what matters",
  description:
    "Capture useful text from the web, keep its source, and organize it in personal workspaces.",
  openGraph: {
    title: "Knowledge Capture — Save what matters",
    description:
      "Capture useful text from the web, keep its source, and organize it in personal workspaces.",
  },
};

const steps = [
  {
    number: "01",
    title: "Capture",
    description: "Select a useful passage, then capture it with the Chrome extension.",
  },
  {
    number: "02",
    title: "Organize",
    description: "Choose a workspace. The page title and URL stay attached.",
  },
  {
    number: "03",
    title: "Rediscover",
    description: "Return to your dashboard and pick up where you left off.",
  },
];

const details = [
  ["The exact passage", "Keep the words you chose, not just another open tab."],
  ["Its original source", "Page title and URL remain with every capture."],
  ["A place to return", "Keep related captures together in personal workspaces."],
];

export default function Home() {
  return (
    <main className="landing-page">
      <MarketingNav />

      <section className="hero-section" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            A personal library for the web
          </p>
          <h1 id="hero-title">
            Capture what matters.
            <span>Keep where you found it.</span>
          </h1>
          <p className="hero-description">
            Save useful text from any webpage, keep its source close, and
            organize it into workspaces you can return to.
          </p>
          <div className="hero-actions">
            <Link
              href="/auth/register"
              className="button-primary"
              aria-label="Get started with Knowledge Capture"
            >
              Get started <span aria-hidden="true">↗</span>
            </Link>
            <a href="#how-it-works" className="button-secondary">
              See how it works <span aria-hidden="true">↓</span>
            </a>
          </div>
          <p className="hero-note">
            <span aria-hidden="true">↳</span> Try the product preview. No account needed.
          </p>
        </div>

        <div id="product-demo" className="hero-demo">
          <ProductDemo />
        </div>
      </section>

      <section id="how-it-works" className="workflow-section" aria-labelledby="workflow-title">
        <div className="section-heading">
          <p className="section-kicker">A small habit with a long memory</p>
          <h2 id="workflow-title">From a useful passage to a place of your own.</h2>
        </div>
        <div className="workflow-grid">
          {steps.map((step, index) => (
            <article className="workflow-step" key={step.number}>
              <div className="step-marker">
                <span>{step.number}</span>
                {index < steps.length - 1 && <span className="step-connector" aria-hidden="true" />}
              </div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="features" className="details-section" aria-labelledby="details-title">
        <div className="details-intro">
          <p className="section-kicker">Nothing important gets detached</p>
          <h2 id="details-title">Keep the detail. Keep the context.</h2>
        </div>
        <div className="details-list">
          {details.map(([title, description], index) => (
            <article className="detail-row" key={title}>
              <span className="detail-number">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="cta-section">
        <div>
          <p className="section-kicker">Your next useful find is out there</p>
          <h2>Keep good ideas within reach.</h2>
        </div>
        <Link href="/auth/register" className="button-primary">
          Create your workspace <span aria-hidden="true">↗</span>
        </Link>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <span className="brand-mark" aria-hidden="true">K</span>
          <span>Knowledge Capture</span>
        </div>
        <p>A personal home for useful knowledge from the web.</p>
        <nav aria-label="Footer navigation">
          <Link href="/auth/login">Sign in</Link>
          <Link href="/auth/register">Get started</Link>
        </nav>
      </footer>
    </main>
  );
}

import Link from "next/link";
import StudioArrow from "./components/StudioArrow";
import OperationsDemo from "./components/OperationsDemo";
import { StudioFrame } from "./components/StudioFrame";
import StudioWork from "./components/StudioWork";
import s from "./studio.module.css";
export const metadata = {
  title: "YY Builds | Websites, Booking & Automation for Small Businesses",
  description:
    "Websites, enquiry forms, online booking and workflow automation for small businesses. Explore independent concepts and working demos from YY Builds.",
  alternates: { canonical: "/" },
};
export default function Home() {
  return (
    <StudioFrame>
      <section className={s.hero}>
        <div className={s.wrap}>
          <div className={s.heroTop}>
            <p className={s.eyebrow}>
              DIGITAL STUDIO FOR SMALL BUSINESSES / NETHERLANDS
            </p>
            <p className={s.availability}>Early-stage digital initiative</p>
          </div>
          <div className={s.heroGrid}>
            <div className={s.heroCopy}>
              <h1>
                Websites, enquiry forms and online booking
                <em>for small businesses.</em>
              </h1>
              <p>
                An independent digital initiative exploring practical websites, booking systems, website checks, AI automation and digital products.
              </p>
              <div className={s.actions}>
                <Link className={s.button} href="/portfolio">
                  Explore the portfolio <StudioArrow />
                </Link>
                <a className={s.inlineLink} href="#live-demo">
                  See a working demo <span aria-hidden="true">↓</span>
                </a>
              </div>
              <p className={s.heroNote}>
                Concepts and demos · Currently in development
              </p>
            </div>
            <Link
              href="/demos"
              className={s.heroVisual}
              aria-label="Open the interactive ServiceFlow demonstration"
            >
              <div className={s.visualIndex} aria-hidden="true">
                <span>YY / Interactive systems</span><span>01 / ServiceFlow</span>
              </div>
              <div className={s.miniApp}>
                <div className={s.miniTop}>
                  <div className={s.miniBrand}>
                    Service<span>Flow</span>
                  </div>
                  <span>DEMO WORKSPACE</span>
                </div>
                <div className={s.miniBody}>
                  <p className={s.miniLabel}>YOUR BUSINESS, AT A GLANCE</p>
                  <h2>A clearer working day.</h2>
                  <div className={s.miniMetrics}>
                    <div>
                      <p>Open jobs</p>
                      <strong>03</strong>
                    </div>
                    <div>
                      <p>To follow up</p>
                      <strong>01</strong>
                    </div>
                    <div>
                      <p>Estimated value</p>
                      <strong>€920</strong>
                    </div>
                  </div>
                  <div className={s.miniColumns}>
                    <div>
                      <p>
                        New enquiry <span>01</span>
                      </p>
                      <div className={s.miniJob}>
                        <span>JOB #104</span>
                        <h3>Kitchen tap replacement</h3>
                        <p>Alex · Amsterdam</p>
                        <div>
                          <span>Assigned to Sam</span>
                          <strong>€145</strong>
                        </div>
                      </div>
                    </div>
                    <div>
                      <p>
                        In progress <span>01</span>
                      </p>
                      <div className={s.miniJob}>
                        <span>JOB #102</span>
                        <h3>Door adjustment</h3>
                        <p>Charlie · Utrecht</p>
                        <div>
                          <span>Assigned to Sam</span>
                          <strong>€95</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className={s.miniBottom}>
                    <span>Illustrative data / interactive concept</span>
                    <span>Open workspace ↗</span>
                  </div>
                </div>
              </div>
              <div className={s.floatingLabel}>
                <span aria-hidden="true"><StudioArrow /></span>
                <div>
                  <strong>From first enquiry to finished job.</strong>
                  <small>Explore how your workflow could look</small>
                </div>
              </div>
            </Link>
          </div>
          <div className={s.heroBottom}>
            <span>Document workflows / Automation / CRM / Websites</span>
            <span>For people who have a business to run.</span>
          </div>
        </div>
      </section>
      <section className={`${s.section} ${s.light}`} id="services">
        <div className={s.wrap}>
          <div className={s.sectionHead}>
            <div>
              <p className={s.eyebrow}>01 / WHAT WE CAN BUILD</p>
              <h2>
                A good first impression.
                <br />A better everyday flow.
              </h2>
            </div>
            <p>
              Start with one practical improvement. Build a connected system as
              your business grows.
            </p>
          </div>
          <div className={s.solutionGrid}>
            {[
{"number":"01","icon":"↗","title":"Websites & maintenance","copy":"Responsive websites, updates and technical fixes.","points":["Website concepts","Mobile layouts","Maintenance"],"href":"/portfolio","link":"Explore concepts"},
{"number":"02","icon":"↗","title":"Online booking","copy":"Simple appointment and enquiry journeys.","points":["Booking forms","Scheduling","Confirmation flows"],"href":"/booking-template","link":"Explore concepts"},
{"number":"03","icon":"↗","title":"Website audits & safety","copy":"Practical checks for website quality and safer data handling.","points":["Broken links","Mobile usability","Form and privacy checks"],"href":"/demos","link":"Explore concepts"},
{"number":"04","icon":"↗","title":"AI & automation","copy":"Explore ways to reduce repetitive tasks.","points":["AI assistants","Workflow concepts","Document processing"],"href":"/demos","link":"Explore concepts"},
{"number":"05","icon":"↗","title":"Digital products","copy":"Reusable templates and interactive prototypes.","points":["Templates","Digital tools","Product concepts"],"href":"/portfolio","link":"Explore concepts"}
            ].map((item) => (
              <div key={item.number} className={s.solutionCard}>
                <div className={s.solutionNumber}>
                  <span>{item.number} / DIGITAL SERVICES</span>
                  <span aria-hidden="true">{item.icon}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.copy}</p>
                <ul>
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <Link className={s.inlineLink} href={item.href}>
                  {item.link} <span aria-hidden="true">↗</span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section id="live-demo" className={s.section}>
        <div className={s.wrap}>
          <div className={s.sectionHead}>
            <div>
              <p className={`${s.eyebrow} ${s.demoIntro}`}>
                02 / LESS THEORY. MORE TRYING.
              </p>
              <h2>
                See the system.
                <br />
                Move the work forward.
              </h2>
            </div>
            <p>
              Explore three interactive concepts. Add a sample job, preview an
              appointment request or run a workflow simulation.
            </p>
          </div>
          <OperationsDemo />
          <p className={s.note}>
            A demonstration of what we can build around your process. Real
            integrations, access controls and data storage are scoped
            separately.
          </p>
        </div>
      </section>
      <section className={`${s.section} ${s.light}`} id="work">
        <div className={s.wrap}>
          <div className={s.sectionHead}>
            <div>
              <p className={s.eyebrow}>03 / SELECTED WEBSITE CONCEPTS</p>
              <h2>
                Different businesses.
                <br />
                Distinctive experiences.
              </h2>
            </div>
            <p>
              Explore the details: service discovery, brand presentation and
              booking journeys across different industries.
            </p>
          </div>
          <article className={s.solutionCard}>
            <p className={s.eyebrow}>AUTOFLOW / AUTOSERVICE CONCEPT</p>
            <h3>From choosing a service to requesting an appointment</h3>
            <p>
              A driver selects a service, describes the issue and requests a time.
              In a live setup, the workshop can receive the request by email or in
              its CRM and confirm the appointment.
            </p>
            <div className={s.actions}>
              <Link className={s.inlineLink} href="/portfolio/autoflow">
                Try the AutoFlow demo ↗
              </Link>
            </div>
          </article>
          <StudioWork />
          <p className={s.note}>
            Independently created demonstration projects. These are concepts,
            not commissioned client work.
          </p>
          <div className={s.allServices}>
            <Link className={s.inlineLink} href="/portfolio">
              Explore the complete portfolio ↗
            </Link>
            <Link className={s.inlineLink} href="/booking-template">
              Try the booking template ↗
            </Link>
            <Link className={s.inlineLink} href="/business-website-demo">
              View the Business Website demo ↗
            </Link>
          </div>
        </div>
      </section>
    </StudioFrame>
  );
}

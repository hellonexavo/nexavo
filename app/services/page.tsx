import Link from "next/link";
import { StudioFrame } from "../components/StudioFrame";
import s from "../studio.module.css";
export const metadata = { title: "Five digital focus areas | YY Builds", description: "Independent digital concepts and prototypes for small businesses.", alternates: { canonical: "/services" } };
const areas = [
["website","Websites & maintenance","Responsive websites, content updates and technical fixes.","/portfolio"],
["booking","Online booking","Appointment requests, scheduling and confirmation flows.","/booking-template"],
["website-audit","Website audits & safety","Website quality, mobile usability, broken links and safer handling of form data.","/demos"],
["automation","AI & automation","AI assistants, document workflows and repetitive task automation.","/demos"],
["digital-products","Digital products","Reusable templates, tools and interactive prototypes.","/portfolio"],
];
export default function Services(){return <StudioFrame><div className={s.wrap}><section className={s.pageHero}><p className={s.eyebrow}>YY / DIGITAL FOCUS AREAS</p><h1>Five practical directions.</h1><p>YY Builds is an early-stage digital initiative. Explore independent concepts and demonstrations in development.</p></section><section className={s.sectionTight}><div className={s.serviceGrid}>{areas.map(([id,title,copy,href],i)=><article className={s.serviceCard} key={id} id={id}><div className={s.serviceTop}><span>0{i+1} / DIGITAL CONCEPT</span></div><h2>{title}</h2><p>{copy}</p><div className={s.serviceBottom}><Link href={href}>Explore demos ↗</Link></div></article>)}</div></section></div></StudioFrame>;}

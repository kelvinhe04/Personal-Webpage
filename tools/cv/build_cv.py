"""The resumes (assets/Kelvin_He_CV_ES.pdf and _EN.pdf), printed by Chromium
from the HTML built here. Edit the text below, then:

    python tools/cv/build_cv.py assets

Needs Playwright (pip install playwright; playwright install chromium) and a
connection (Roboto and Font Awesome come from their CDNs). Each PDF has to stay
on two A4 pages: check the page count after a change.
"""
import sys, html
from playwright.sync_api import sync_playwright

SITE = "https://kelvin-he.netlify.app/"
C = SITE + "assets/img/certificados/"
H = SITE + "assets/img/honores/"

def q(s): return s.replace(" ", "%20")

LANG = {
"es": dict(
 out="Kelvin_He_CV_ES.pdf", title="Kelvin He - Currículum", htmllang="es",
 role="Desarrollo y Gestión de Software", city="Ciudad de Panamá, Condado del Rey, P.H. Kings Park",
 profile="Estudiante de cuarto año de Desarrollo y Gestión de Software en la Universidad Tecnológica de Panamá, enfocado en convertirme en desarrollador fullstack. Finalista Nacional en la JIC 2026 con RiskTrail. Habilidad para resolver problemas, trabajar en equipo y adaptarme a nuevas tecnologías, con un fuerte compromiso con el aprendizaje continuo.",
 h_profile="Perfil", h_edu="Educación", h_lang="Idiomas", h_exp="Experiencia en Pasantías", h_proj="Proyectos",
 h_skills="Habilidades", h_certs="Certificados", h_awards="Premios",
 edu=["Universidad Tecnológica de Panamá","Licenciatura en Desarrollo y Gestión de Software","Estudiante de cuarto año (2023 - Presente)","Fecha de graduación prevista: 2026"],
 langs=[("Español","Nivel nativo"),("Inglés","Nivel avanzado (B1+)"),("Mandarín","Nivel intermedio (HSK4)"),("Cantonés","Nivel intermedio")],
 exp=[
  ("Pasante de Desarrollo de Software | KW Obarrio Real Estate — Remoto May 2026 – Jun 2026",[
   "Diseñé y desarrollé un sistema automatizado para la generación dinámica de landing pages de marketing inmobiliario, integrado al portal central de la empresa.",
   "Migré la arquitectura a un entorno nativo desacoplado (PHP 8.5 y JavaScript puro), eliminando dependencias de frameworks y WordPress.",
   "Implementé un flujo orientado a eventos que consume JSON emitido por triggers de MySQL tras la publicación de propiedades desde el backend central en Python.",
   "Construí un motor de enrutamiento dinámico con .htaccess para URLs amigables para SEO y componentes frontend responsivos enfocados en conversión.",
   "Realicé pruebas de integración y simulaciones de payloads con Postman en staging local."]),
  ("Pasante de Desarrollo de Software | peqa.ai — Remoto Ene 2026 – Mar 2026",[
   "Contribuí a una plataforma FinTech con IA (<i>FinButler AI</i>) construida con arquitectura de microservicios.",
   "Resolví problemas críticos de producción (autenticación, transacciones) como desarrollador Fullstack/QA.",
   "Mejoré la UX del frontend con React y Tailwind CSS.",
   "Depuré la comunicación frontend-backend (React + FastAPI).",
   "Implementé manejo seguro de sesiones en múltiples pestañas.",
   "Trabajé con Docker, PostgreSQL, Redis y servicios de IA."]),
  ("Pasantía en Desarrollo Web y Multimedia | Universidad Tecnológica de Panamá (UTP) — Presencial Julio 2025 – Octubre 2025",[
   "Participé en el proyecto DiGITED de la Dirección de Innovación y Tecnología Educativa.",
   "Trabajé en el desarrollo Frontend con Vue.js y Backend con Flask.",
   "Contribuí al diseño e implementación de soluciones tecnológicas para el ámbito educativo.",
   "Colaboré en el desarrollo de aplicaciones web interactivas y dinámicas, mejorando la experiencia de usuario."]),
  ("Pasantía en Inteligencia de Negocios | Insignia Financial Advisors (IFA BPO) — Remoto Junio 2025 – Julio 2025",[
   "Participé en un programa de formación y desarrollo en Inteligencia de Negocios, realizando tareas básicas del departamento bajo supervisión técnica.",
   "Utilicé herramientas como Excel y Power BI para análisis de datos y generación de reportes.",
   "Colaboré en proyectos prácticos con herramientas reales en un entorno profesional.",
   "Desarrollé habilidades analíticas y de resolución de problemas en un entorno de trabajo remoto."]),
 ],
 projects=[
  ("RiskTrail (Sistema GIS de Riesgo en Senderismo | Finalista Nacional JIC 2026)","https://risktrail.irvincodes.dev/","08/2026",
   "Proyecto en equipo (desarrollador backend) de un sistema de información geográfica que calcula un índice dinámico de riesgo para rutas de senderismo, combinando biomecánica, elevación DEM y clima en tiempo real (WBGT, lluvia) para encontrar el camino más seguro. Desarrollado con Python, FastAPI, PostgreSQL/PostGIS, pgRouting, Vue 3, TypeScript y Docker."),
  ("Checkers (Juego Full Stack | Oponente con IA)","https://github.com/kelvinhe04/Checkers","05/2026",
   "Plataforma full stack de damas con oponente de IA basado en Minimax con poda alfa-beta en 3 niveles de dificultad, sincronización de tablero en tiempo real con WebSockets y motor de reglas autoritativo en el servidor."),
  ("Pokémon Battle Rooms (Aplicación Web en Tiempo Real)","https://pokemon-battle-rooms-frontend.onrender.com/","05/2026",
   "Aplicación web de batallas 1v1 en tiempo real con salas por código, datos en vivo de PokéAPI, persistencia en MongoDB, motor de batalla en el servidor, WebSockets, autenticación con Clerk y Stripe."),
  ("Healthora (E-commerce | Full Stack)","https://healthora-shop.vercel.app/","04/2026",
   "E-commerce de farmacia y salud con catálogo de 200 productos, carrito persistente, checkout con Stripe, autenticación con Clerk, MongoDB y panel admin con métricas en tiempo real."),
  ("PollClass (Encuestas en Tiempo Real para el Aula | Full Stack)","https://pollclass.vercel.app/","04/2026",
   "Aplicación web de encuestas en tiempo real: los estudiantes votan desde el celular con un código de 6 caracteres y los resultados se actualizan cada 3-5 segundos. Desarrollada con React, Vite, Tailwind CSS, Bun, Hono, MongoDB y JWT."),
  ("IntelliDocs (Sistema de Análisis de Documentos con IA)","https://intellidocs-1.onrender.com/","12/2025",
   "Desarrollé una plataforma multimodal de análisis de documentos con Python, FastAPI y Streamlit, impulsada por Gemini 2.5 Flash de Google. Incluye búsqueda semántica, chat interactivo con documentos y comparación inteligente de PDFs e imágenes."),
 ],
 h_hard="Habilidades Técnicas", h_soft="Habilidades Blandas",
 soft=["Resolución de problemas y pensamiento analítico","Trabajo en equipo y colaboración","Comunicación efectiva","Responsabilidad y gestión del tiempo","Creatividad y pensamiento crítico"],
 certs=[
  ("ONE | Entrega del Challenge Taranis Black – Alura Latam · Oracle Next Education – 11/2026", C+"Alura_Entrega_Challenge_Taranis_Black.pdf"),
  ("ONE | Inmersión: Agentes de IA para Negocios – Alura Latam · Oracle Next Education – 10/2026", C+"ONE_Inmersion_Agentes_de_IA_para_Negocios.png"),
  ("Programa de Python e Inteligencia Artificial – Samsung Innovation Campus – 12/2025", C+q("Kelvin He Wu-8-999-1950-SIC1792-2025.pdf")),
  ("Machine Learning Explainability - Kaggle - 11/2025", C+q("Machine Learning Explainability.png")),
  ("Intro to Machine Learning - Kaggle - 11/2025", C+q("Intro to Machine Learning.png")),
  ("Python – Kaggle 10/2025", C+"Python_Kaggle.png"),
  ("Certificación en Linux Unhatched - Cisco Networking Academy 28/10/2025", C+"Linux_Unhatched_certificate.pdf"),
  ("Oracle Cloud Infrastructure 2025 Certified AI Foundations Associate - Oracle University 14/10/2025", C+"Oracle_Cloud_Infrastructure_2025_Certified_AI_Foundations_Associate.pdf"),
  ("Certificación en Informática Forense - Academia Progenios 09/2025", C+"Certificado_Inform%C3%A1tica_Forense.pdf"),
 ],
 awards=[
  ("Finalista Nacional – Jornada de Iniciación Científica (JIC) 2026", C+"Certificado_Finalista_JIC_Nacional_2026_RiskTrail.jpeg","10/2026",
   "SENACYT · Universidad Tecnológica de Panamá",
   "RiskTrail fue finalista, en la categoría de Ingeniería, de la JIC Nacional 2026, celebrada en la ciudad de Panamá del 21 al 23 de octubre de 2026 (IESTEC 2026), tras ser seleccionado en la JIC UTP en Coclé. Equipo: Irvin Benitez, Roy Barrera y Kelvin He; asesor: José Chirú Figueroa."),
  ("Certificado de Honor al Mérito – Capítulo de Honor 2026", H+q("Honor Certificate of Merit - Chapter of Honor 2026.jpg"),"10/2026",
   "Universidad Tecnológica de Panamá",
   "Integrante del Capítulo de Honor por segundo año consecutivo (2025 y 2026) por excelencia académica en la Facultad de Ingeniería de Sistemas Computacionales."),
  ("Título Honorífico – Desarrollador Junior", H+"Honorific%20Title%20%E2%80%93%20Junior%20Developer.png","09/2026",
   "Departamento de Programación de Computadoras – FISC, Universidad Tecnológica de Panamá",
   "Reconocimiento a la participación activa en proyectos académicos extracurriculares."),
 ],
),
"en": dict(
 out="Kelvin_He_CV_EN.pdf", title="Kelvin He - Resume", htmllang="en",
 role="Software Development and Management", city="Panama City, Condado del Rey, P.H. Kings Park",
 profile="Fourth-year Software Development and Management student at the Technological University of Panama, focused on becoming a fullstack developer. National Finalist at JIC 2026 with RiskTrail. Skilled in problem-solving, teamwork, and adapting to new technologies, with a strong commitment to continuous learning.",
 h_profile="Profile", h_edu="Education", h_lang="Languages", h_exp="Internship Experience", h_proj="Projects",
 h_skills="Skills", h_certs="Certificates", h_awards="Awards",
 edu=["Technological University of Panama","Bachelor's Degree in Software Development and Management","Fourth Year undergraduate student (2023 - Present)","Expected Graduation Date: 2026"],
 langs=[("Spanish","Native Level"),("English","Advanced Level (B1+)"),("Mandarin","Intermediate Level (HSK4)"),("Cantonese","Intermediate Level")],
 exp=[
  ("Software Development Intern | KW Obarrio Real Estate — Remote May 2026 – Jun 2026",[
   "Designed and developed an automated system for the dynamic generation of real estate marketing landing pages, integrated into the company’s central portal.",
   "Moved the architecture to a decoupled native stack (vanilla PHP 8.5 and JavaScript), removing dependencies on frameworks and WordPress.",
   "Implemented an event-driven flow consuming JSON emitted by MySQL triggers after property publications from the Python-based central backend.",
   "Built a dynamic routing engine with .htaccess for SEO-friendly URLs and responsive frontend components focused on conversion.",
   "Ran integration tests and payload simulations with Postman in local staging."]),
  ("Software Development Intern | peqa.ai — Remote Jan 2026 – Mar 2026",[
   "Contributed to an AI-powered FinTech platform (<i>FinButler AI</i>) built on a microservices architecture.",
   "Resolved critical production issues (auth, transactions) as a Fullstack/QA developer.",
   "Improved frontend UX using React & Tailwind CSS.",
   "Debugged frontend-backend communication (React + FastAPI).",
   "Implemented secure multi-tab session handling.",
   "Worked with Docker, PostgreSQL, Redis and AI services."]),
  ("Internship in Web Development and Multimedia | Universidad Tecnológica de Panamá (UTP) — On-site July 2025 – October 2025",[
   "Participated in the DiGITED project within the Directorate of Innovation and Educational Technology.",
   "Worked on Frontend development using Vue.js and Backend with Flask.",
   "Contributed to the design and implementation of technological solutions for the educational field.",
   "Assisted in the development of interactive and dynamic web applications, enhancing user experience."]),
  ("Internship in Business Intelligence | Insignia Financial Advisors (IFA BPO) — Remote June 2025 – July 2025",[
   "Participated in a training and development program in the Business Intelligence field, working on basic tasks within the department under technical supervision.",
   "Utilized tools such as Excel and Power BI for data analysis and report generation.",
   "Collaborated on practical projects using real-world tools in a professional environment.",
   "Developed analytical skills and problem-solving abilities in a remote work setting."]),
 ],
 projects=[
  ("RiskTrail (GIS Hiking Risk System | JIC 2026 National Finalist)","https://risktrail.irvincodes.dev/","08/2026",
   "Team project (backend developer) of a geographic information system that computes a dynamic risk index for hiking routes, combining biomechanics, DEM elevation and live weather (WBGT, rain) to find the safest path. Built with Python, FastAPI, PostgreSQL/PostGIS, pgRouting, Vue 3, TypeScript and Docker."),
  ("Checkers (Full Stack Game | AI Opponent)","https://github.com/kelvinhe04/Checkers","05/2026",
   "Full-stack checkers platform with an AI opponent built on Minimax with alpha-beta pruning across 3 difficulty levels, real-time board sync via WebSockets and a server-authoritative rules engine."),
  ("Pokémon Battle Rooms (Real-time Web App)","https://pokemon-battle-rooms-frontend.onrender.com/","05/2026",
   "Real-time 1v1 battle web app with code-based rooms, live PokéAPI data, MongoDB persistence, a server-side battle engine, WebSockets, Clerk auth and Stripe."),
  ("Healthora (E-commerce | Full Stack)","https://healthora-shop.vercel.app/","04/2026",
   "Pharmacy and health e-commerce with a 200-product catalog, persistent cart, Stripe checkout, Clerk authentication, MongoDB and an admin panel with real-time metrics."),
  ("PollClass (Real-time Classroom Polling | Full Stack)","https://pollclass.vercel.app/","04/2026",
   "Real-time classroom polling web app: students vote from their phones with a 6-character code and results refresh every 3-5 seconds. Built with React, Vite, Tailwind CSS, Bun, Hono, MongoDB and JWT."),
  ("IntelliDocs (AI Document Analysis System)","https://intellidocs-1.onrender.com/","12/2025",
   "Engineered a multimodal document analysis platform using Python, FastAPI, and Streamlit, powered by Google's Gemini 2.5 Flash. Features semantic search, interactive document chat, and smart comparison capabilities for processing PDFs and images efficiently."),
 ],
 h_hard="Hard Skills", h_soft="Soft Skills",
 soft=["Problem-Solving & Analytical Thinking","Teamwork & Collaboration","Effective Communication","Responsibility & Time Management","Creativity & Critical Thinking"],
 certs=[
  ("ONE | Taranis Black Challenge Delivery – Alura Latam · Oracle Next Education – 11/2026", C+"Alura_Entrega_Challenge_Taranis_Black.pdf"),
  ("ONE | Immersion: AI Agents for Business – Alura Latam · Oracle Next Education – 10/2026", C+"ONE_Inmersion_Agentes_de_IA_para_Negocios.png"),
  ("Python and Artificial Intelligence Program – Samsung Innovation Campus – 12/2025", C+q("Kelvin He Wu-8-999-1950-SIC1792-2025.pdf")),
  ("Machine Learning Explainability - Kaggle - 11/2025", C+q("Machine Learning Explainability.png")),
  ("Intro to Machine Learning - Kaggle - 11/2025", C+q("Intro to Machine Learning.png")),
  ("Python – Kaggle 10/2025", C+"Python_Kaggle.png"),
  ("Certification in Linux Unhatched - Cisco Networking Academy 28/10/2025", C+"Linux_Unhatched_certificate.pdf"),
  ("Oracle Cloud Infrastructure 2025 Certified AI Foundations Associate - Oracle University 14/10/2025", C+"Oracle_Cloud_Infrastructure_2025_Certified_AI_Foundations_Associate.pdf"),
  ("Certification in Forensic Computing - Academia Progenios 09/2025", C+"Certificado_Inform%C3%A1tica_Forense.pdf"),
 ],
 awards=[
  ("National Finalist – Scientific Initiation Conference (JIC) 2026", C+"Certificado_Finalista_JIC_Nacional_2026_RiskTrail.jpeg","10/2026",
   "SENACYT · Universidad Tecnológica de Panamá",
   "RiskTrail was a finalist, in the Engineering category, at the National Scientific Initiation Conference (JIC) 2026, held in Panama City on Oct 21–23, 2026 (IESTEC 2026), after being selected at JIC UTP in Coclé. Team: Irvin Benitez, Roy Barrera and Kelvin He; advisor: José Chirú Figueroa."),
  ("Certificate of Honor for Merit – Honor Chapter 2026", H+q("Honor Certificate of Merit - Chapter of Honor 2026.jpg"),"10/2026",
   "Technological University of Panama",
   "Member of the Honor Chapter for the second consecutive year (2025 and 2026) for dedication, responsibility and academic excellence in the Faculty of Computer Systems Engineering."),
  ("Honorific Title – Junior Developer", H+"Honorific%20Title%20%E2%80%93%20Junior%20Developer.png","09/2026",
   "Departamento de Programación de Computadoras – FISC, Technological University of Panama",
   "Recognition of commitment and active participation in extracurricular academic projects and initiatives."),
 ],
)}

HARD = [("Programming Languages","Java, C#, JavaScript, TypeScript, PHP, Python"),
        ("Web Technologies","HTML, CSS, Tailwind CSS, Bootstrap"),
        ("Frameworks","React, Vue, Flask, FastAPI, Hono"),
        ("Databases & Caching","SQL Server, MySQL, MariaDB, SQLite, PostgreSQL, MongoDB, Redis"),
        ("Version Control","Git, GitHub"),
        ("DevOps / Tools","Docker"),
        ("Design Tools","Figma"),
        ("Database Tools","HeidiSQL, phpMyAdmin, DBeaver")]

LINK = '<i class="fa-solid fa-link lk"></i>'

def page(L):
    e = html.escape
    def a(href, inner): return f'<a href="{href}">{inner}</a>'
    h = []
    h.append(f'<div class="head"><h1>Kelvin He</h1><div class="role">{e(L["role"])}</div><div class="contact">'
             f'<span><i class="fa-solid fa-envelope"></i> {a("mailto:kelvinhe04@gmail.com","kelvinhe04@gmail.com")}</span>'
             f'<span><i class="fa-solid fa-phone"></i> 69963888</span>'
             f'<span><i class="fa-solid fa-location-dot"></i> {e(L["city"])}</span><br>'
             f'<span><i class="fa-brands fa-github"></i> {a("https://github.com/kelvinhe04","https://github.com/kelvinhe04")}</span>'
             f'<span><i class="fa-brands fa-linkedin"></i> {a("https://www.linkedin.com/in/kelvin-he-wu/","https://www.linkedin.com/in/kelvin-he-wu/")}</span><br>'
             f'<span><i class="fa-solid fa-link"></i> {a(SITE,SITE)}</span></div></div>')
    h.append(f'<h2>{L["h_profile"]}</h2><p>{e(L["profile"])}</p>')
    langs = "".join(f'<li><b>{e(n)}</b> - {e(v)}</li>' for n, v in L["langs"])
    h.append(f'<div class="cols"><div><h2>{L["h_edu"]}</h2>' + "".join(f'<div>{e(x)}</div>' for x in L["edu"]) +
             f'</div><div><h2>{L["h_lang"]}</h2><ul>{langs}</ul></div></div>')
    h.append(f'<h2>{L["h_exp"]}</h2>')
    for t, bs in L["exp"]:
        h.append(f'<div class="job"><b>{e(t)}</b><ul class="tight">' + "".join(f'<li>{b if "<i>" in b else e(b)}</li>' for b in bs) + '</ul></div>')
    h.append(f'<div class="pb"></div><h2 class="first">{L["h_proj"]}</h2>')
    for t, u, d, desc in L["projects"]:
        h.append(f'<div class="row"><div><b>{a(u, e(t)+" "+LINK)}</b><div>{e(desc)}</div></div><div class="d">{d}</div></div>')
    hard = "".join(f'<li><b>{e(k)}:</b> {e(v)}</li>' for k, v in HARD)
    soft = "".join(f'<li>{e(s)}</li>' for s in L["soft"])
    certs = "".join(f'<li>{a(u, e(t)+" "+LINK)}</li>' for t, u in L["certs"])
    h.append(f'<div class="cols sk"><div><h2>{L["h_skills"]}</h2><b>{L["h_hard"]}</b><ul class="tight">{hard}</ul>'
             f'<b>{L["h_soft"]}</b><ul class="tight">{soft}</ul></div>'
             f'<div><h2>{L["h_certs"]}</h2><ul class="certs">{certs}</ul></div></div>')
    h.append(f'<h2>{L["h_awards"]}</h2>')
    for t, u, d, org, desc in L["awards"]:
        h.append(f'<div class="row"><div><b>{a(u, e(t)+" "+LINK)}</b><div class="org">{e(org)}</div><div>{e(desc)}</div></div><div class="d">{d}</div></div>')
    return f'''<!doctype html><html lang="{L["htmllang"]}"><head><meta charset="utf-8"><title>{L["title"]}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:ital,wght@0,400;0,700;1,400&display=swap">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
<style>
@page{{size:A4;margin:28pt 43pt 24pt}}
*{{box-sizing:border-box}}
body{{margin:0;font:400 9.4pt/1.34 Roboto,sans-serif;color:#000}}
a{{color:inherit;text-decoration:none}}
.head{{text-align:center;margin-bottom:10pt}}
h1{{font-size:22pt;line-height:1.2;margin:0}}
.role{{font-style:italic;font-size:12pt;margin:1pt 0 3pt}}
.contact{{line-height:1.55}} .contact span{{margin:0 6pt}} .contact i{{font-size:9pt}}
h2{{font-size:11.5pt;margin:9pt 0 4pt;padding-bottom:1pt;border-bottom:1.3pt solid #000;line-height:1.3}}
h2.first{{margin-top:0}}
p{{margin:0}}
ul{{margin:0;padding-left:12pt}} ul.tight li{{margin:0}}
.job{{margin-top:3pt;break-inside:avoid}} .job>b{{display:block}}
.cols{{display:grid;grid-template-columns:1fr 1fr;column-gap:17pt}}
.cols h2{{margin-top:9pt}}
.row{{display:grid;grid-template-columns:1fr 42pt;column-gap:54pt;margin-top:4pt;break-inside:avoid;grid-template-columns:1fr auto}}
.row>div:first-child{{max-width:410pt}}
.d{{text-align:right;white-space:nowrap}}
.org{{font-style:italic}}
.lk{{font-size:7.5pt;margin-left:2pt}}
.certs li{{margin-bottom:2.5pt}}
.sk ul.tight li{{margin:0}}
.pb{{break-after:page}}
</style></head><body>{"".join(h)}</body></html>'''

if __name__ == "__main__":
    outdir = sys.argv[1]
    with sync_playwright() as p:
        b = p.chromium.launch()
        for k, L in LANG.items():
            pg = b.new_page()
            pg.set_content(page(L), wait_until="networkidle")
            pg.evaluate("document.fonts.ready")
            pg.pdf(path=f"{outdir}/{L['out']}", prefer_css_page_size=True, print_background=True)
            pg.close()
        b.close()

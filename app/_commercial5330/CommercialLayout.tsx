import type { ReactNode } from "react";
import Header from "./CommercialHeader";
import Footer from "./CommercialFooter";
import "./commercial.css";
export default function CommercialLayout({children,native=false}:{children:ReactNode,native?:boolean}){return <><div className="commercial5330 commercial-header-scope"><Header/></div>{native?<div id="main">{children}</div>:<div className="commercial5330">{children}</div>}<div className="commercial5330"><Footer/></div></>}

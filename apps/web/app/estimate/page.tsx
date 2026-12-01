import type {Metadata} from 'next';
import EstimatePanel from './estimate-panel';
import './estimate.css';
export const metadata:Metadata={title:'Your estimate',description:'Review and approve your estimate.',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <EstimatePanel/>;}

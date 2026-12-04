// Mounts the real New estimate sheet inside a signed-in workspace shell (root font at 90%, like production).
import {createRoot} from 'react-dom/client';
import NewEstimate from '../../apps/web/app/new-estimate';
createRoot(document.getElementById('root')!).render(<div className="company-workspace"><NewEstimate organization="00000000-0000-4000-8000-000000000001" onClose={()=>{}} onOpenRequest={()=>{}}/></div>);

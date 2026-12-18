import { redirect } from 'next/navigation'
export default function Legacy({params}:{params:{serverId:string}}){
 redirect('/?community='+encodeURIComponent(params.serverId))
}

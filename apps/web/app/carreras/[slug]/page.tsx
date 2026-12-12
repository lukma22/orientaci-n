import {notFound} from 'next/navigation';
import CareerPage from '../../../components/CareerPage';
export default async function Page({params}:{params:Promise<{slug:string}>}) {
  const {slug}=await params;
  // Las carreras dependen de las respuestas de cada participante: aquí solo se valida el formato.
  if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||slug.length>160)notFound();
  return <CareerPage slug={slug}/>;
}

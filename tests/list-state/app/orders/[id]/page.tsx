export default async function Order({ params }: { params: Promise<{ id: string }> }) {
  return <h1>{(await params).id}</h1>;
}

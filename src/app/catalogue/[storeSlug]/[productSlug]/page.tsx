import ProductDetail from "./product-detail";

type PageProps = {
  params: Promise<{ storeSlug: string; productSlug: string }>;
};

export default async function ProductPage({ params }: PageProps) {
  const { storeSlug, productSlug } = await params;
  return <ProductDetail key={`${storeSlug}/${productSlug}`} storeSlug={storeSlug} productSlug={productSlug} />;
}

"use client";
import { useSearchParams } from "next/navigation";
import authService from "@/services/auth.service";
import { submitOnce } from "@/lib/submit-once";
import {useEffect,useRef,useState} from 'react';
import {Alert,Box,Button,Chip,CircularProgress,Dialog,DialogActions,DialogContent,DialogTitle,FormControl,FormControlLabel,IconButton,InputLabel,MenuItem,Paper,Select,Snackbar,Stack,Switch,Tab,Tabs,Table,TableBody,TableCell,TableContainer,TableHead,TablePagination,TableRow,TextField,Typography} from '@mui/material';
import AddOutlined from '@mui/icons-material/AddOutlined';import EditOutlined from '@mui/icons-material/EditOutlined';import InventoryOutlined from '@mui/icons-material/InventoryOutlined';import HistoryOutlined from '@mui/icons-material/HistoryOutlined';import DeleteOutline from '@mui/icons-material/DeleteOutline';import ArrowUpward from '@mui/icons-material/ArrowUpward';import ArrowDownward from '@mui/icons-material/ArrowDownward';
import {useLocale,useTranslations} from 'next-intl';
import { Link } from '@/i18n/routing';
import { PageUrls } from '@/lib/pages';
import { productImageUrl } from '@/lib/product-format';
import type { AdminProductStatus } from '@/services/catalogAdminService';
import {useAuth} from '@/contexts/AuthContext';import {hasPermission} from '@/lib/permissions';
import {beginSave,imageErrors,inventoryErrors,productErrors,saveFailed,saveSucceeded,type FormState}from '@/lib/catalog-admin-form';
import {catalogAdminService,type CategoryOption,type AdminLanguage,type AdminProduct,type AdminProductImage,type AdminVariant,type InventoryChange,type ProductPayload,type VariantChoice,type VariantChoices,type VariantPayload}from '@/services/catalogAdminService';

import {
  adminName, editableTranslations, firstErrorLocale, fromDateInput, isPublishedAt, localDateInput,
  publicationDate, publicationErrors, translationEdits,
} from '@/lib/catalog-publication-form';
import CatalogTranslationsForm from './CatalogTranslationsForm';
import ProductPageDialog from './ProductPageDialog';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import CatalogPublicationList, {
  addLanguageFilter, catalogApiMessage, emptyLanguageFilter, PublicationCheckbox,
  translationApiErrors, type LanguageFilter, type Selection,
} from './CatalogPublicationList';
import { usePanelUnsaved } from '@/components/panel/usePanelUnsaved';
import ProductAttributeFields, { useProductAttributeFields } from '@/components/catalog/ProductAttributeFields';
import { categoryAttributePath, scopedAttributes } from '@/services/catalogAttributesService';
import panelMessages from "@/dictionaries/fa/panel.json";

const statusLabels: Record<AdminProductStatus, string> = { draft: panelMessages.catalogProductsAdmin.draft, pending: panelMessages.catalogProductsAdmin.pending, published: panelMessages.catalogProductsAdmin.published, rejected: panelMessages.catalogProductsAdmin.rejected, inactive: panelMessages.catalogProductsAdmin.inactive };
const readyBase = PageUrls.WebsiteDashboard.CatalogProducts;
const faNumber = new Intl.NumberFormat('fa-IR');

function productForm(languages: AdminLanguage[], item?: AdminProduct | null): ProductPayload {
  return {
    category_id: item?.category_id ?? 0, base_price_toman: item?.base_price_toman ?? 0,
    product_type: item?.product_type ?? null,
    discount_percent: item?.discount_percent ?? 0, status: item?.status ?? 'draft',
    published_at: item?.published_at ?? null, ...(item && { version: item.version }),
    translations: editableTranslations('product', languages.map(language => language.code), item?.translations),
  };
}
const emptyVariant=(languages:AdminLanguage[]):VariantPayload=>({sku:'',price_toman:0,stock:0,is_active:true,reason:'',translations:Object.fromEntries(languages.map(l=>[l.code,{model:''}]))});
const apiErrors = translationApiErrors;

function VariantOptionField({ field, choices, variant, selection, onChange, error }: {
  field: 'color' | 'size';
  choices: VariantChoice[];
  variant: AdminVariant | null;
  selection: string | null | undefined;
  onChange: (selection: string | null) => void;
  error?: string;
}) {
  const t = useTranslations('common.catalogAdmin');
  const locale = useLocale();
  const labels = Object.entries(variant?.translations ?? {}).flatMap(([code, translation]) => {
    const label = translation[field]?.trim();
    return label ? [{ code, label }] : [];
  });
  const previous = labels.find(({ code }) => code === locale)?.label ?? variant?.[field] ?? labels[0]?.label;
  const existing = previous && choices.find(choice =>
    labels.length > 0 && labels.every(({ code, label }) => (
      label.toLowerCase() === (choice.labels[code] ?? choice.labels.en).toLowerCase()
    )),
  );
  const value = selection === undefined ? (existing ? existing.key : previous ? 'legacy' : '') : selection ?? '';

  return <TextField select fullWidth label={t(field)} value={value}
    onChange={event => onChange(event.target.value || null)}
    error={Boolean(error)} helperText={error || t('chooseStandardOption')}>
    <MenuItem value="">{t(field === 'color' ? 'noColor' : 'noSize')}</MenuItem>
    {value === 'legacy' && <MenuItem disabled value="legacy">{previous}</MenuItem>}
    {choices.map(choice => <MenuItem key={choice.key} value={choice.key}>
      <Stack component="span" direction="row" gap={1} alignItems="center">
        {choice.swatch && <Box component="span" aria-hidden="true"
          sx={{ width: 18, height: 18, border: '1px solid', borderColor: 'divider', borderRadius: '50%', bgcolor: choice.swatch }} />}
        <span dir={field === 'size' ? 'ltr' : 'auto'}>{choice.labels[locale] ?? choice.labels.en}</span>
      </Stack>
    </MenuItem>)}
  </TextField>;
}

export default function CatalogProductsAdmin({designerId, productId}: {designerId?: string; productId?: string}){
  const panelText = useTranslations("panel.catalogProductsAdmin");
  const initialQuery = useSearchParams().get("q") ?? "";
 const t=useTranslations('common.catalogAdmin');const{user}=useAuth();const[items,setItems]=useState<AdminProduct[]>([]),[languages,setLanguages]=useState<AdminLanguage[]>([]),[categories,setCategories]=useState<CategoryOption[]>([]);const[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(''),[page,setPage]=useState(0),[total,setTotal]=useState(0),[search,setSearch]=useState(initialQuery),[categoryFilter,setCategoryFilter]=useState(''),[statusFilter,setStatusFilter]=useState('');
 const[open,setOpen]=useState(false),[editing,setEditing]=useState<AdminProduct|null>(null),[form,setForm]=useState<ProductPayload>({category_id:0,base_price_toman:0,discount_percent:0,status:'draft',published_at:null,translations:{}}),[tab,setTab]=useState('fa'),[errors,setErrors]=useState<Record<string,string>>({}),[save,setSave]=useState<FormState>({phase:'idle',message:''});
 const[variants,setVariants]=useState<AdminVariant[]>([]),[variantOpen,setVariantOpen]=useState(false),[variantEditing,setVariantEditing]=useState<AdminVariant|null>(null),[variantForm,setVariantForm]=useState<VariantPayload>({sku:'',price_toman:0,is_active:true,translations:{}}),[variantErrors,setVariantErrors]=useState<Record<string,string>>({});const[inventoryOpen,setInventoryOpen]=useState(false),[inventoryVariant,setInventoryVariant]=useState<AdminVariant|null>(null),[inventory,setInventory]=useState({stock:0,reason:''}),[history,setHistory]=useState<InventoryChange[]|null>(null);const[images,setImages]=useState<AdminProductImage[]>([]),[imageOpen,setImageOpen]=useState(false),[imageEditing,setImageEditing]=useState<AdminProductImage|null>(null),[imageForm,setImageForm]=useState<{file:File|null;alt:Record<string,string>;is_primary:boolean}>({file:null,alt:{},is_primary:false}),[imageFieldErrors,setImageFieldErrors]=useState<Record<string,string>>({});
 const [languageFilter, setLanguageFilter] = useState<LanguageFilter>(emptyLanguageFilter);
 const [designerFilter, setDesignerFilter] = useState(designerId ?? '');
 const [designerChoices, setDesignerChoices] = useState<{id:number;name:string}[]>([]);
 const [counts, setCounts] = useState<Partial<Record<AdminProductStatus, number>>>({});
 const [variantChoices, setVariantChoices] = useState<VariantChoices | null>(null);
 const [selection, setSelection] = useState<Selection>({});
 const [initial, setInitial] = useState('');
 const loadSequence = useRef(0);
 const close = usePanelUnsaved(open && JSON.stringify(form) !== initial, () => setOpen(false));
 const canPublish = hasPermission(user?.permissions, 'catalog.products.publish');
 const canApproveReview = canPublish && hasPermission(user?.permissions, 'designers.products.approve');
 const canRejectReview = hasPermission(user?.permissions, 'designers.products.reject');
 const [reviewing, setReviewing] = useState<number | null>(null);
 const [rejecting, setRejecting] = useState<AdminProduct | null>(null);
 const [rejectReason, setRejectReason] = useState('');
 const [pageProduct, setPageProduct] = useState<{ id: number; name: string } | null>(null);
 const canCreate=hasPermission(user?.permissions,'catalog.products.create'),canUpdate=hasPermission(user?.permissions,'catalog.products.update'),canVariant=hasPermission(user?.permissions,'catalog.variants.manage'),canInventory=hasPermission(user?.permissions,'catalog.inventory.adjust'),canViewVariants=hasPermission(user?.permissions,'catalog.variants.view'),canViewImages=hasPermission(user?.permissions,'catalog.images.view'),canManageImages=hasPermission(user?.permissions,'catalog.images.manage');const defaultCode=languages.find(l=>l.is_default)?.code||'fa';
 const load = async () => {
   const sequence = ++loadSequence.current;
   setLoading(true);
   setLoadError('');
   try {
     const query = new URLSearchParams({ page: String(page + 1), per_page: '20' });
     if (search.trim()) query.set('search', search.trim());
     if (categoryFilter) query.set('category_id', categoryFilter);
     if (designerFilter) query.set('designer_id', designerFilter);
     if (productId) query.set('product_id', productId);
     if (statusFilter) query.set('display_status', statusFilter);
     addLanguageFilter(query, languageFilter);
     const response = await catalogAdminService.products(query);
     if (sequence !== loadSequence.current) return;
     setItems(response.products.data);
     setTotal(response.products.total);
     setCounts(response.counts);
     setDesignerChoices(response.designers);
     setLanguages(response.languages);
     setCategories(response.categories);
   } catch (error) {
     if (sequence === loadSequence.current) setLoadError(catalogApiMessage(error));
   } finally {
     if (sequence === loadSequence.current) setLoading(false);
   }
 };
 useEffect(() => {
   const timer = setTimeout(load, search ? 300 : 0);
   return () => { clearTimeout(timer); loadSequence.current++; };
 }, [page, search, categoryFilter, statusFilter, languageFilter, designerFilter, productId]); // eslint-disable-line react-hooks/exhaustive-deps

 const start = async (item: AdminProduct) => {
   try {
     const response = await catalogAdminService.product(item.id);
     const { product, languages: activeLanguages } = response;
     const payload = productForm(activeLanguages, product);
     setLanguages(response.languages);
     setCategories(response.categories);
     setEditing(product);
     setForm(payload);
     setInitial(JSON.stringify(payload));
     setErrors({});
     setSave({ phase: 'idle', message: '' });
     setTab(activeLanguages.some(language => language.code === 'fa') ? 'fa' : activeLanguages[0]?.code ?? '');
     setVariants([]);
     setVariantChoices(null);
     setImages([]);
     setOpen(true);
     if (product && canViewVariants) {
       const options = await catalogAdminService.variants(product.id);
       setVariants(options.variants);
       setVariantChoices(options.choices);
     }
     if (product && canViewImages) setImages((await catalogAdminService.images(product.id)).images);
   } catch (error) {
     setLoadError(catalogApiMessage(error));
   }
 };

 const variantCompleteness = editing?.translation_completeness ?? {};
 const category = categories.find(item => item.id === form.category_id);
 const attributeState = useProductAttributeFields(open && form.category_id ? categoryAttributePath(form.category_id) : null);
 const pendingAttributes = !!form.attributes?.length && (attributeState.loading || attributeState.error);
 const categoryWarnings = form.status === 'published' && form.category_id
   ? languages.filter(({ code }) => {
       const translation = form.translations[code];
       if (translation?.status !== 'published') return false;
       const visibleAt = Math.max(Date.now(), publicationDate(form.published_at)?.getTime() ?? 0,
         publicationDate(translation.published_at)?.getTime() ?? 0);
       return !category?.is_active || (publicationDate(category.published_at)?.getTime() ?? 0) > visibleAt
         || !isPublishedAt(category.translations[code], visibleAt);
     }) : [];
 const categoryWarning = categoryWarnings.map(language => panelText("categoryWarning") + language.name + panelText("categoryWarning2")).join(' ');

 const showErrors = (fields: Record<string, string>, message: string) => {
   setErrors(fields);
   setSave(saveFailed(message));
   const failed = firstErrorLocale(fields, languages.map(language => language.code));
   if (failed) setTab(failed);
 };
 const [runSubmit] = useState(submitOnce);
 const submit = async () => {
   if (!editing || pendingAttributes) return;
   const local = { ...publicationErrors(form.translations, variantCompleteness), ...productErrors(form) };
   if (Object.keys(local).length) {
     showErrors(local, panelText("submit"));
     return;
   }
   if (categoryWarning && !window.confirm(categoryWarning + panelText("submit2"))) return;
   setSave(beginSave());
   setErrors({});
   try {
     const submitted = { ...form, attributes: scopedAttributes(form.attributes, attributeState.fields) };
     const saved = await catalogAdminService.updateProduct(editing.id, submitted);
     const payload = productForm(languages, saved);
     setEditing(saved);
     setForm(payload);
     setInitial(JSON.stringify(payload));
     setSave(saveSucceeded(t('saved')));
     await load();
   } catch (error) {
     showErrors(translationApiErrors(error), catalogApiMessage(error));
   }
 };
 const startVariant = (variant?: AdminVariant) => {
   if (!variantChoices) return;
   setVariantEditing(variant ?? null);
   setVariantForm(variant ? {
     sku: variant.sku, price_toman: variant.price_toman, is_active: variant.is_active, version: variant.version,
     translations: Object.fromEntries(languages.map(language => [
       language.code, { model: variant.translations[language.code]?.model ?? '' },
     ])),
   } : { ...emptyVariant(languages), price_toman: form.base_price_toman });
   setVariantErrors({});
   setVariantOpen(true);
 };
 const saveVariant=async()=>{if(!editing)return;const local:Record<string,string>={};if(!variantForm.sku.trim())local.sku=panelText("saveVariant");if(!Number.isSafeInteger(variantForm.price_toman)||variantForm.price_toman<0)local.price_toman=panelText("saveVariant2");if(!variantEditing){if(!Number.isInteger(variantForm.stock)||Number(variantForm.stock)<0)local.stock=panelText("saveVariant2");if(!variantForm.reason?.trim())local.reason=panelText("saveVariant3")}if(Object.keys(local).length){setVariantErrors(local);return}setSave(beginSave());try{if(variantEditing)await catalogAdminService.updateVariant(variantEditing.id,variantForm);else await catalogAdminService.createVariant({...variantForm,product_model_id:editing.product_model_id});setVariantOpen(false);const [updated,product]=await Promise.all([catalogAdminService.variants(editing.id),catalogAdminService.product(editing.id)]);setVariants(updated.variants);setEditing(product.product);setSave(saveSucceeded(t('saved')))}catch(e){setVariantErrors(apiErrors(e));setSave(saveFailed(catalogApiMessage(e)))}};
 const adjust=async()=>{if(!inventoryVariant)return;const local=inventoryErrors(inventory);if(Object.keys(local).length){setVariantErrors(local);return}setSave(beginSave());try{await catalogAdminService.adjustInventory(inventoryVariant.id,{...inventory,version:inventoryVariant.version});setInventoryOpen(false);if(editing){const [updated,product]=await Promise.all([catalogAdminService.variants(editing.id),catalogAdminService.product(editing.id)]);setVariants(updated.variants);setEditing(product.product);}setSave(saveSucceeded(t('saved')))}catch(e){setVariantErrors(apiErrors(e));setSave(saveFailed(catalogApiMessage(e)))}};
 const showHistory=async(v:AdminVariant)=>{setHistory(await catalogAdminService.inventoryHistory(v.id))};const categoryName=(id:number)=>adminName(categories.find(c=>c.id===id)?.translations ?? {}) || (id ? `#${id}` : panelText("categoryName"));
 const startImage=(image?:AdminProductImage)=>{setImageEditing(image||null);setImageForm({file:null,is_primary:image?.is_primary??images.length===0,alt:Object.fromEntries(languages.map(l=>[l.code,image?.translations[l.code]?.alt||'']))});setImageFieldErrors({});setImageOpen(true)};
 const saveImage=async()=>{if(!editing)return;const local=imageErrors(imageForm);if(Object.keys(local).length){setImageFieldErrors(local);return}const body=new FormData();body.append('image',imageForm.file!);body.append('is_primary',imageForm.is_primary?'1':'0');body.append('position',String(imageEditing?.position??images.length));for(const[code,alt]of Object.entries(imageForm.alt))body.append(`alt[${code}]`,alt);setSave(beginSave());try{if(imageEditing)await catalogAdminService.replaceImage(imageEditing.id,body);else await catalogAdminService.createImage(editing.id,body);setImages((await catalogAdminService.images(editing.id)).images);setImageOpen(false);setSave(saveSucceeded(t('saved')))}catch(e){setImageFieldErrors(apiErrors(e));setSave(saveFailed(catalogApiMessage(e)))}};
 const reorder=async(image:AdminProductImage,delta:number)=>{if(!editing)return;const sorted=[...images].sort((a,b)=>a.position-b.position);const index=sorted.findIndex(i=>i.id===image.id),next=index+delta;if(next<0||next>=sorted.length)return;[sorted[index],sorted[next]]=[sorted[next],sorted[index]];setImages(await catalogAdminService.reorderImages(editing.id,{items:sorted.map((i,position)=>({id:i.id,position})),primary_id:sorted.find(i=>i.is_primary)?.id||null}))};
 const makePrimary=async(image:AdminProductImage)=>{if(!editing)return;setImages(await catalogAdminService.reorderImages(editing.id,{items:images.map((i,position)=>({id:i.id,position})),primary_id:image.id}))};
 const removeImage=async(image:AdminProductImage)=>{if(!editing||!window.confirm(t('confirmDeleteImage')))return;await catalogAdminService.deleteImage(image.id);setImages((await catalogAdminService.images(editing.id)).images)};
 const review = async (item: AdminProduct, action: 'approve-and-publish' | 'reject', reason?: string) => {
   if (action === 'reject' && !reason) return;
   setReviewing(item.id);
   try {
     await catalogAdminService.reviewProduct(item.id, item.version, action, reason);
     setRejecting(null);
     await load();
   } catch (failure) {
     setLoadError(catalogApiMessage(failure));
   } finally { setReviewing(null); }
 };
 return <Stack spacing={2}>
  <Stack direction={{xs:'column',sm:'row'}} gap={1}>
    {canUpdate && <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogDiscounts}>{panelText("button")}</Button>}
    {canViewVariants && <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogBulk}>{panelText("button2")}</Button>}
  </Stack>
  <Paper sx={{p:2,borderRadius:2}}><Stack direction={{xs:'column',md:'row'}} gap={2}>
    <TextField size="small" label={t('search')} value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
    <TextField select size="small" label={t('category')} value={categoryFilter} sx={{ minWidth: 160 }}
      onChange={event => { setCategoryFilter(event.target.value); setPage(0); }}>
      <MenuItem value="">{t('all')}</MenuItem>{categories.map(category => <MenuItem key={category.id} value={String(category.id)}>{categoryName(category.id)}</MenuItem>)}
    </TextField>
    <TextField select size="small" label={panelText("label")} value={designerFilter} sx={{ minWidth: 160 }}
      onChange={event => { setDesignerFilter(event.target.value); setPage(0); }}>
      <MenuItem value="">{panelText("menuItem")}</MenuItem>{designerChoices.map(designer => <MenuItem key={designer.id} value={String(designer.id)}>{designer.name}</MenuItem>)}
    </TextField>
    <Box flex={1} />
    {hasPermission(user?.permissions, "panel.products.export") && <Button onClick={async () => {
      try {
        const response = await fetch((process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api") + "/v1/admin/catalog/products/export", {
          headers: { Authorization: "Bearer " + authService.getToken() },
        });
        if (!response.ok) throw new Error();
        const href = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = href;
        link.download = "products.csv";
        link.click();
        URL.revokeObjectURL(href);
      } catch {
        setLoadError(panelText("onClick"));
      }
    }}>{panelText("button3")}</Button>}
    {canCreate && <Button component={Link} href={readyBase + 'new/'} variant="contained" startIcon={<AddOutlined />}>{panelText("button4")}</Button>}
  </Stack></Paper>
  <Tabs value={statusFilter} onChange={(_, status) => { setStatusFilter(status); setPage(0); }} variant="scrollable" scrollButtons="auto" aria-label={panelText("arialabel")}>
    <Tab value="" label={panelText("label2") + faNumber.format(Object.values(counts).reduce((sum, count) => sum + Number(count), 0)) + ')'} />
    {(Object.keys(statusLabels) as AdminProductStatus[]).map(status => <Tab key={status} value={status} label={statusLabels[status] + ' (' + faNumber.format(counts[status] ?? 0) + ')'} />)}
  </Tabs>
  <CatalogPublicationList resource="products" languages={languages} canPublish={canPublish}
    filter={languageFilter} onFilter={filter => { setLanguageFilter(filter); setPage(0); }}
    selection={selection} onSelection={setSelection} reload={load} />
  {loadError&&<Alert severity="error" action={<Button onClick={load}>{t('retry')}</Button>}>{loadError}</Alert>}
  <TableContainer component={Paper}>
    <Table aria-label={panelText("arialabel2")} sx={{ minWidth: 760 }}>
      <TableHead><TableRow>{canPublish && <TableCell padding="checkbox">{panelText("tableCell")}</TableCell>}
        {[panelText("tableRow"), panelText("tableRow2"), panelText("label"), panelText("tableRow3"), panelText("tableRow4"), panelText("status"), panelText("tableRow5")].map(label => <TableCell key={label}>{label}</TableCell>)}
      </TableRow></TableHead>
      <TableBody>{loading ? <TableRow><TableCell colSpan={canPublish ? 8 : 7} align="center"><CircularProgress aria-label={t('loading')} /></TableCell></TableRow>
        : items.map(product => <TableRow key={product.id} hover>
          {canPublish && <TableCell padding="checkbox">{!product.is_composed && <PublicationCheckbox item={product}
            name={adminName(product.translations) || String(product.id)} selection={selection} onSelection={setSelection} />}</TableCell>}
          <TableCell component="th" scope="row"><Stack direction="row" gap={1.5} alignItems="center">
            {product.photo && <Box component="img" src={productImageUrl(product.photo, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api')} alt=""
              sx={{ width: 48, height: 48, borderRadius: 1, objectFit: 'cover', flexShrink: 0 }} />}
            {adminName(product.translations) || t('missingTranslation')}
          </Stack></TableCell>
          <TableCell>{categoryName(product.category_id)}</TableCell>
          <TableCell>{designerChoices.find(designer => designer.id === product.designer_id)?.name ?? '—'}</TableCell>
          <TableCell>{faNumber.format(product.display_price)}</TableCell>
          <TableCell>{faNumber.format(product.display_stock)}</TableCell>
          <TableCell><Chip size="small" label={statusLabels[product.display_status]} color={product.display_status === 'published' ? 'success'
            : product.display_status === 'rejected' ? 'error' : product.display_status === 'pending' ? 'warning' : 'default'} /></TableCell>
          <TableCell>
            {product.display_status === 'pending' && canApproveReview && <Button size="small" disabled={reviewing === product.id}
              onClick={() => void review(product, 'approve-and-publish')}>{panelText("button5")}</Button>}
            {product.display_status === 'pending' && canRejectReview && <Button size="small" color="error" disabled={reviewing === product.id}
              onClick={() => { setRejectReason(''); setRejecting(product); }}>{panelText("reject")}</Button>}
            {product.is_composed
              ? <IconButton component={Link} href={readyBase + product.id + '/'} aria-label={t('edit')}><EditOutlined /></IconButton>
              : <IconButton aria-label={t('edit')} onClick={() => void start(product)} disabled={!canUpdate}><EditOutlined /></IconButton>}
            <IconButton aria-label={panelText("arialabel3")} title={panelText("arialabel3")} onClick={() => setPageProduct({ id: product.id, name: adminName(product.translations) })}><StorefrontOutlined /></IconButton>
          </TableCell>
        </TableRow>)}
        {!loading && !items.length && <TableRow><TableCell colSpan={canPublish ? 8 : 7} align="center">
          <Stack gap={1} alignItems="center" sx={{ py: 2 }}>
            {t('empty')}
            {canCreate && !search && !categoryFilter && !statusFilter && !designerFilter &&
              <Button component={Link} href={readyBase + 'new/'} variant="outlined">{panelText("button6")}</Button>}
          </Stack>
        </TableCell></TableRow>}
      </TableBody>
    </Table>
    <TablePagination component="div" count={total} page={page} onPageChange={(_, value) => setPage(value)} rowsPerPage={20} rowsPerPageOptions={[20]} />
  </TableContainer>
  {pageProduct && <ProductPageDialog product={pageProduct} canUpdate={canUpdate} onClose={() => setPageProduct(null)} />}
  <Dialog open={Boolean(rejecting)} onClose={() => reviewing === null && setRejecting(null)} fullWidth maxWidth="xs">
    <DialogTitle>{panelText("dialogTitle")}</DialogTitle>
    <DialogContent><TextField fullWidth multiline minRows={2} label={panelText("label3")} value={rejectReason}
      onChange={event => setRejectReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} sx={{ mt: 1 }} /></DialogContent>
    <DialogActions>
      <Button disabled={reviewing !== null} onClick={() => setRejecting(null)}>{panelText("cancel")}</Button>
      <Button variant="contained" color="error" disabled={reviewing !== null || !rejectReason.trim()}
        onClick={() => rejecting && void review(rejecting, 'reject', rejectReason.trim())}>{panelText("dialogTitle")}</Button>
    </DialogActions>
  </Dialog>
  {open && editing && <Paper component="section" aria-labelledby="product-form-title" variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Typography id="product-form-title" component="h2" variant="h6" sx={{ mb: 2 }}>{t('editProduct')}</Typography>
    <Box>
      <CatalogTranslationsForm type="product" languages={languages} translations={form.translations}
        completeness={variantCompleteness} active={tab} onTab={setTab}
        onChange={(translations, locale, patch) => setForm(current => ({
          ...current, translations: locale && patch ? {
            ...current.translations, [locale]: translationEdits(current.translations[locale] ?? {}, patch),
          } : translations,
        }))}
        errors={errors} canPublish={canPublish} disabled={save.phase === 'loading'} />
      <TextField fullWidth id="catalog-product-type" label={t('productType')} value={form.product_type ?? ''} disabled={Boolean(editing?.review_status)} error={!!errors.product_type} helperText={errors.product_type} onChange={event => setForm(value => ({ ...value, product_type: event.target.value || null }))}/>
      <Stack direction={{xs:'column',md:'row'}} gap={2} sx={{mt:2}}><FormControl fullWidth error={!!errors.category_id}><InputLabel id="product-category">{t('category')}</InputLabel><Select labelId="product-category" label={t('category')} value={form.category_id||''} onChange={e=>setForm(f=>({...f,category_id:Number(e.target.value)}))}>{categories.map(c=><MenuItem key={c.id} value={c.id}>{categoryName(c.id)}</MenuItem>)}</Select>{errors.category_id&&<Typography color="error" variant="caption">{errors.category_id}</Typography>}</FormControl><TextField fullWidth type="number" label={t('basePrice')} value={form.base_price_toman} onChange={e=>setForm(f=>({...f,base_price_toman:Number(e.target.value)}))} error={!!errors.base_price_toman} helperText={errors.base_price_toman || panelText("helperText")}/><TextField fullWidth type="number" label={t('discountPercent')} value={form.discount_percent} onChange={e=>setForm(f=>({...f,discount_percent:Number(e.target.value)}))} error={!!errors.discount_percent} helperText={errors.discount_percent}/></Stack><Stack direction={{xs:'column',md:'row'}} gap={2} sx={{mt:2}}><FormControl fullWidth><InputLabel id="product-overall-status">{panelText("inputLabel")}</InputLabel><Select labelId="product-overall-status" label={panelText("inputLabel")} value={form.status} onChange={e=>setForm(f=>({...f,status:e.target.value as ProductPayload['status']}))}>{['draft','published','inactive'].map(s=><MenuItem key={s} value={s}>{t(s)}</MenuItem>)}</Select></FormControl><TextField fullWidth type="datetime-local" label={panelText("label4")} slotProps={{inputLabel:{shrink:true}}} value={localDateInput(form.published_at)} onChange={e=>setForm(f=>({...f,published_at:fromDateInput(e.target.value)}))}/></Stack>
      <Alert severity="info" sx={{ mt: 2 }}>{panelText("alert")}</Alert>
      {categoryWarning && <Alert severity="warning" sx={{ mt: 2 }}>{categoryWarning}</Alert>}
      {open && form.category_id > 0 && <Box sx={{ mt: 2 }}>
        <ProductAttributeFields state={attributeState} saved={editing?.attributes} changes={form.attributes} errors={errors}
          disabled={save.phase === 'loading'} onChange={attributes => setForm(current => ({ ...current, attributes }))} />
      </Box>}
      {save.phase === 'error' && <Alert severity="error" role="alert" sx={{ mt: 2 }}>{errors.translations || save.message}</Alert>}
   {editing&&canViewVariants&&<Box sx={{mt:4}}><Stack direction="row" justifyContent="space-between"><Typography variant="h6">{t('variants')}</Typography><Button startIcon={<AddOutlined/>} onClick={()=>startVariant()} disabled={!canVariant || !variantChoices || Boolean(editing.review_status)}>{t('newVariant')}</Button></Stack><TableContainer><Table size="small" aria-label={t('variants')}><TableHead><TableRow><TableCell>{t('sku')}</TableCell><TableCell>{t('combination')}</TableCell><TableCell>{t('price')}</TableCell><TableCell>{t('stock')}</TableCell><TableCell>{t('status')}</TableCell><TableCell>{t('actions')}</TableCell></TableRow></TableHead><TableBody>{variants.map(v=><TableRow key={v.id}><TableCell component="th" scope="row">{v.sku}</TableCell><TableCell>{[v.translations[defaultCode]?.color,v.translations[defaultCode]?.size,v.translations[defaultCode]?.model].filter(Boolean).join(' / ')||t('missingTranslation')}</TableCell><TableCell>{v.price_toman.toLocaleString()}</TableCell><TableCell>{v.stock}</TableCell><TableCell>{v.is_active?t('active'):t('inactive')}</TableCell><TableCell><IconButton aria-label={t('edit')} onClick={()=>startVariant(v)} disabled={!canVariant}><EditOutlined/></IconButton><IconButton aria-label={t('adjustInventory')} onClick={()=>{setInventoryVariant(v);setInventory({stock:v.stock,reason:''});setVariantErrors({});setInventoryOpen(true)}} disabled={!canInventory}><InventoryOutlined/></IconButton><IconButton aria-label={t('history')} onClick={()=>showHistory(v)}><HistoryOutlined/></IconButton></TableCell></TableRow>)}</TableBody></Table></TableContainer></Box>}
   {editing&&canViewImages&&<Box sx={{mt:4}}><Stack direction={{xs:'column',sm:'row'}} justifyContent="space-between" gap={1}><Typography variant="h6">{t('images')}</Typography><Button startIcon={<AddOutlined/>} onClick={()=>startImage()} disabled={!canManageImages}>{t('uploadImage')}</Button></Stack>{!images.length?<Alert severity="info" sx={{mt:1}}>{t('imagePlaceholder')}</Alert>:<Stack spacing={1} sx={{mt:1}}>{images.map((image,index)=><Paper variant="outlined" key={image.id} sx={{p:1}}><Stack direction={{xs:'column',sm:'row'}} gap={2} alignItems={{sm:'center'}}><Box component="img" src={image.thumbnail_url} alt={image.translations[defaultCode]?.alt||''} sx={{width:96,height:72,objectFit:'cover',borderRadius:1,bgcolor:'grey.100'}}/><Box flex={1}><Typography>{image.translations[defaultCode]?.alt||t('missingTranslation')}</Typography><Stack direction="row" gap={.5}>{image.is_primary&&<Chip size="small" color="primary" label={t('mainImage')}/>} {languages.map(l=><Chip key={l.code} size="small" label={`${l.code}: ${image.translations[l.code]?.alt?t('translated'):t('missing')}`}/>)}</Stack></Box><Stack direction="row"><IconButton aria-label={t('moveUp')} disabled={!canManageImages||index===0} onClick={()=>reorder(image,-1)}><ArrowUpward/></IconButton><IconButton aria-label={t('moveDown')} disabled={!canManageImages||index===images.length-1} onClick={()=>reorder(image,1)}><ArrowDownward/></IconButton><Button size="small" disabled={!canManageImages||image.is_primary} onClick={()=>makePrimary(image)}>{t('makeMain')}</Button><IconButton aria-label={t('replaceImage')} disabled={!canManageImages} onClick={()=>startImage(image)}><EditOutlined/></IconButton><IconButton aria-label={t('deleteImage')} disabled={!canManageImages} onClick={()=>removeImage(image)}><DeleteOutline/></IconButton></Stack></Stack></Paper>)}</Stack>}</Box>}
    </Box>
    <Stack direction="row" justifyContent="flex-end" gap={1} sx={{ mt: 2 }}>
      <Button onClick={close} disabled={save.phase === 'loading'}>{t('close')}</Button>
      <Button onClick={() => runSubmit(submit)} variant="contained" disabled={save.phase === 'loading' || pendingAttributes || !canUpdate}>
        {save.phase === 'loading' ? <CircularProgress size={20} /> : t('save')}
      </Button>
    </Stack>
  </Paper>}
  <Dialog open={variantOpen} onClose={() => setVariantOpen(false)} fullWidth maxWidth="md">
    <DialogTitle>{variantEditing ? t('editVariant') : t('newVariant')}</DialogTitle>
    <DialogContent>
      <Stack spacing={2} sx={{ pt: 1 }}>
        <TextField label={t('sku')} value={variantForm.sku} onChange={event => setVariantForm(form => ({ ...form, sku: event.target.value }))}
          error={Boolean(variantErrors.sku)} helperText={variantErrors.sku} />
        <TextField type="number" label={t('price')} value={variantForm.price_toman}
          onChange={event => setVariantForm(form => ({ ...form, price_toman: Number(event.target.value) }))}
          error={Boolean(variantErrors.price_toman)} helperText={variantErrors.price_toman} />
        {!variantEditing && <>
          <TextField type="number" label={t('stock')} value={variantForm.stock ?? 0}
            onChange={event => setVariantForm(form => ({ ...form, stock: Number(event.target.value) }))}
            error={Boolean(variantErrors.stock)} helperText={variantErrors.stock} />
          <TextField label={t('reason')} value={variantForm.reason ?? ''}
            onChange={event => setVariantForm(form => ({ ...form, reason: event.target.value }))}
            error={Boolean(variantErrors.reason)} helperText={variantErrors.reason} />
        </>}
        <FormControlLabel control={<Switch checked={variantForm.is_active}
          onChange={event => setVariantForm(form => ({ ...form, is_active: event.target.checked }))} />} label={t('active')} />
        {variantChoices && <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          {(['color', 'size'] as const).map(field => {
            const key = `${field}_key` as const;
            return <VariantOptionField key={field} field={field} choices={variantChoices[field]}
              variant={variantEditing} selection={variantForm[key]}
              onChange={value => setVariantForm(form => ({ ...form, [key]: value }))}
              error={variantErrors[key]} />;
          })}
        </Stack>}
        {languages.map(language => <TextField key={language.code} fullWidth dir={language.direction}
          label={`${t('model')} (${language.code})`} value={variantForm.translations[language.code]?.model ?? ''}
          onChange={event => setVariantForm(form => ({
            ...form, translations: { ...form.translations, [language.code]: { model: event.target.value } },
          }))} />)}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={() => setVariantOpen(false)}>{t('cancel')}</Button>
      <Button variant="contained" onClick={() => runSubmit(saveVariant)} disabled={save.phase === 'loading'}>{t('save')}</Button>
    </DialogActions>
  </Dialog>
  <Dialog open={inventoryOpen} onClose={()=>setInventoryOpen(false)}><DialogTitle>{t('adjustInventory')}</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}><TextField type="number" label={t('stock')} value={inventory.stock} onChange={e=>setInventory(v=>({...v,stock:Number(e.target.value)}))} error={!!variantErrors.stock} helperText={variantErrors.stock}/><TextField label={t('reason')} value={inventory.reason} onChange={e=>setInventory(v=>({...v,reason:e.target.value}))} error={!!variantErrors.reason} helperText={variantErrors.reason}/></Stack></DialogContent><DialogActions><Button onClick={()=>setInventoryOpen(false)}>{t('cancel')}</Button><Button variant="contained" onClick={adjust}>{t('save')}</Button></DialogActions></Dialog>
  <Dialog open={history!==null} onClose={()=>setHistory(null)} fullWidth><DialogTitle>{t('inventoryHistory')}</DialogTitle><DialogContent><Table size="small"><TableHead><TableRow><TableCell>{t('before')}</TableCell><TableCell>{t('after')}</TableCell><TableCell>{t('change')}</TableCell><TableCell>{t('reason')}</TableCell><TableCell>{t('actor')}</TableCell></TableRow></TableHead><TableBody>{history?.map(h=><TableRow key={h.id}><TableCell>{h.before}</TableCell><TableCell>{h.after}</TableCell><TableCell>{h.delta}</TableCell><TableCell>{h.reason}</TableCell><TableCell>{`${h.first_name||''} ${h.last_name||''}`.trim()||h.email}</TableCell></TableRow>)}</TableBody></Table></DialogContent></Dialog>
  <Dialog open={imageOpen} onClose={()=>setImageOpen(false)} fullWidth maxWidth="sm"><DialogTitle>{imageEditing?t('replaceImage'):t('uploadImage')}</DialogTitle><DialogContent><Stack spacing={2} sx={{pt:1}}><Button component="label" variant="outlined">{imageForm.file?.name||t('chooseImage')}<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setImageForm(v=>({...v,file:e.target.files?.[0]||null}))}/></Button>{imageFieldErrors.image&&<Typography color="error" variant="caption">{imageFieldErrors.image}</Typography>}{languages.map(l=><TextField key={l.code} label={`${t('altText')} (${l.code})`} value={imageForm.alt[l.code]||''} onChange={e=>setImageForm(v=>({...v,alt:{...v.alt,[l.code]:e.target.value}}))} error={!!imageFieldErrors[`alt.${l.code}`]} helperText={imageFieldErrors[`alt.${l.code}`]} dir={l.direction}/>) }<FormControlLabel control={<Switch checked={imageForm.is_primary} onChange={e=>setImageForm(v=>({...v,is_primary:e.target.checked}))}/>} label={t('mainImage')}/><Typography variant="caption">{t('imageLimits')}</Typography></Stack></DialogContent><DialogActions><Button onClick={()=>setImageOpen(false)}>{t('cancel')}</Button><Button variant="contained" onClick={() => runSubmit(saveImage)} disabled={save.phase==='loading'}>{save.phase==='loading'?<CircularProgress size={20}/>:t('save')}</Button></DialogActions></Dialog>
  <Snackbar open={save.phase==='success'} autoHideDuration={3000} onClose={()=>setSave({phase:'idle',message:''})}><Alert severity="success">{save.message}</Alert></Snackbar>
 </Stack>
}

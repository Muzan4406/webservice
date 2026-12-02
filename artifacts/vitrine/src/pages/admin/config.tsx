import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import {
  useGetPaymentConfig, useUpdatePaymentConfig,
  useConfirmVipPurchase, useGetAppSettings, useUpdateAppSettings,
  getGetPaymentConfigQueryKey, getGetAppSettingsQueryKey,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { ArrowLeft } from 'lucide-react';

export default function AdminConfigPage() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const { data: config } = useGetPaymentConfig({ query: { queryKey: getGetPaymentConfigQueryKey() } });
  const { data: appSettings } = useGetAppSettings({ query: { queryKey: getGetAppSettingsQueryKey() } });
  const { mutate: updateConfig, isPending: isUpdating } = useUpdatePaymentConfig();
  const { mutate: confirmVip, isPending: isConfirming } = useConfirmVipPurchase();
  const { mutate: updateAppSettings, isPending: isUpdatingApp } = useUpdateAppSettings();

  const [form, setForm] = useState({
    tmoneyEnabled: true, moovMoneyEnabled: true,
    moovMoneyNumber: '', moovMoneyUssdCode: '',
    withdrawCity: 'Tsevie', withdrawStreet: 'Kpali24',
  });
  const [appForm, setAppForm] = useState({
    maintenanceMode: false, maintenanceMessage: '',
    internationalDepositMaintenance: false, internationalDepositMaintenanceMessage: '',
    liveScoresMaintenance: false, liveScoresMaintenanceMessage: '',
    vipPriceFcfa: 5000,
    whatsappChannelUrl: '', whatsappSupport1Url: '', whatsappSupport2Url: '',
    telegramSupportUrl: '',
  });
  const [vipUserId, setVipUserId] = useState('');

  useEffect(() => {
    if (config) {
      setForm({
        tmoneyEnabled: config.tmoneyEnabled,
        moovMoneyEnabled: config.moovMoneyEnabled,
        moovMoneyNumber: config.moovMoneyNumber || '',
        moovMoneyUssdCode: config.moovMoneyUssdCode || '',
        withdrawCity: (config as any).withdrawCity || 'Tsevie',
        withdrawStreet: (config as any).withdrawStreet || 'Kpali24',
      });
    }
  }, [config]);

  useEffect(() => {
    if (appSettings) {
      setAppForm({
        maintenanceMode: appSettings.maintenanceMode,
        maintenanceMessage: appSettings.maintenanceMessage || '',
        internationalDepositMaintenance: appSettings.internationalDepositMaintenance,
        internationalDepositMaintenanceMessage: appSettings.internationalDepositMaintenanceMessage || '',
        liveScoresMaintenance: appSettings.liveScoresMaintenance,
        liveScoresMaintenanceMessage: appSettings.liveScoresMaintenanceMessage || '',
        vipPriceFcfa: appSettings.vipPriceFcfa,
        whatsappChannelUrl: appSettings.whatsappChannelUrl || '',
        whatsappSupport1Url: appSettings.whatsappSupport1Url || '',
        whatsappSupport2Url: appSettings.whatsappSupport2Url || '',
        telegramSupportUrl: appSettings.telegramSupportUrl || '',
      });
    }
  }, [appSettings]);

  const handleSaveConfig = () => {
    updateConfig({ data: form }, {
      onSuccess: () => { toast.success('Configuration paiements mise à jour.'); queryClient.invalidateQueries({ queryKey: getGetPaymentConfigQueryKey() }); },
      onError: () => toast.error('Impossible de mettre à jour.'),
    });
  };

  const handleSaveAppSettings = () => {
    updateAppSettings({
      data: {
        maintenanceMode: appForm.maintenanceMode,
        maintenanceMessage: appForm.maintenanceMessage || undefined,
        internationalDepositMaintenance: appForm.internationalDepositMaintenance,
        internationalDepositMaintenanceMessage: appForm.internationalDepositMaintenanceMessage || undefined,
        liveScoresMaintenance: appForm.liveScoresMaintenance,
        liveScoresMaintenanceMessage: appForm.liveScoresMaintenanceMessage || undefined,
        vipPriceFcfa: appForm.vipPriceFcfa,
        whatsappChannelUrl: appForm.whatsappChannelUrl || undefined,
        whatsappSupport1Url: appForm.whatsappSupport1Url || undefined,
        whatsappSupport2Url: appForm.whatsappSupport2Url || undefined,
        telegramSupportUrl: appForm.telegramSupportUrl || undefined,
      },
    }, {
      onSuccess: () => { toast.success('Paramètres app mis à jour.'); queryClient.invalidateQueries({ queryKey: getGetAppSettingsQueryKey() }); },
      onError: () => toast.error('Impossible de mettre à jour.'),
    });
  };

  const handleConfirmVip = () => {
    if (!vipUserId.trim()) { toast.error('Entrez l\'ID utilisateur.'); return; }
    confirmVip({ data: { userId: Number(vipUserId) } }, {
      onSuccess: () => { toast.success('Statut VIP accordé.'); setVipUserId(''); },
      onError: (err: any) => toast.error(err?.data?.error ?? 'Erreur.'),
    });
  };

  const sf = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
  const sa = (k: string, v: any) => setAppForm(f => ({ ...f, [k]: v }));

  return (
    <div className="min-h-screen bg-[#F4F6FB] pb-8">
      <div className="bg-gradient-to-br from-[#1a2a5e] to-[#0f1a3e] p-6 pb-8">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation('/admin')} className="text-white/70 hover:text-white"><ArrowLeft className="w-6 h-6" /></button>
          <h1 className="text-2xl font-bold text-white">Configuration</h1>
        </div>
      </div>

      <div className="px-4 -mt-4 space-y-4">
        {/* App Settings */}
        <Card>
          <CardContent className="p-5 space-y-4">
            <p className="text-sm font-semibold text-muted-foreground uppercase">Paramètres Application</p>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">Mode maintenance</p>
                <p className="text-xs text-muted-foreground">Affiche une page de maintenance aux utilisateurs</p>
              </div>
              <input type="checkbox" checked={appForm.maintenanceMode} onChange={e => sa('maintenanceMode', e.target.checked)} className="w-5 h-5 rounded" />
            </div>
            {appForm.maintenanceMode && (
              <div className="space-y-1.5">
                <Label>Message de maintenance</Label>
                <Input value={appForm.maintenanceMessage} onChange={e => sa('maintenanceMessage', e.target.value)} placeholder="Message affiché aux utilisateurs" />
              </div>
            )}
            <Separator />
            <p className="text-sm font-medium text-muted-foreground">Maintenance par service</p>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">Dépôt international</p>
                <p className="text-xs text-muted-foreground">Le dépôt national reste disponible.</p>
              </div>
              <input
                type="checkbox"
                checked={appForm.internationalDepositMaintenance}
                onChange={e => sa('internationalDepositMaintenance', e.target.checked)}
                aria-label="Mettre le dépôt international en maintenance"
                className="w-5 h-5 rounded"
              />
            </div>
            {appForm.internationalDepositMaintenance && (
              <div className="space-y-1.5">
                <Label>Message pour le dépôt international</Label>
                <Input
                  value={appForm.internationalDepositMaintenanceMessage}
                  onChange={e => sa('internationalDepositMaintenanceMessage', e.target.value)}
                  placeholder="Ex. Le dépôt international revient bientôt."
                />
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold">Scores en direct</p>
                <p className="text-xs text-muted-foreground">Masque les scores, matchs et détails football aux utilisateurs.</p>
              </div>
              <input
                type="checkbox"
                checked={appForm.liveScoresMaintenance}
                onChange={e => sa('liveScoresMaintenance', e.target.checked)}
                aria-label="Mettre les scores en direct en maintenance"
                className="w-5 h-5 rounded"
              />
            </div>
            {appForm.liveScoresMaintenance && (
              <div className="space-y-1.5">
                <Label>Message pour les scores en direct</Label>
                <Input
                  value={appForm.liveScoresMaintenanceMessage}
                  onChange={e => sa('liveScoresMaintenanceMessage', e.target.value)}
                  placeholder="Ex. Le service des scores revient bientôt."
                />
              </div>
            )}
            <Separator />
            <div className="space-y-1.5">
              <Label>Prix VIP (FCFA)</Label>
              <Input type="number" value={appForm.vipPriceFcfa} onChange={e => sa('vipPriceFcfa', Number(e.target.value))} />
            </div>
            <Separator />
            <p className="text-sm font-medium text-muted-foreground">Liens Support</p>
            {[
              { key: 'whatsappChannelUrl', label: '📢 Canal WhatsApp', ph: 'https://wa.me/…' },
              { key: 'whatsappSupport1Url', label: '💬 Support WhatsApp 1', ph: 'https://wa.me/…' },
              { key: 'whatsappSupport2Url', label: '💬 Support WhatsApp 2', ph: 'https://wa.me/…' },
              { key: 'telegramSupportUrl', label: '✈️ Telegram Support', ph: 'https://t.me/…' },
            ].map(({ key, label, ph }) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input placeholder={ph} value={(appForm as any)[key]} onChange={e => sa(key, e.target.value)} />
              </div>
            ))}
            <Button className="w-full" onClick={handleSaveAppSettings} disabled={isUpdatingApp}>
              {isUpdatingApp ? 'Enregistrement…' : 'Enregistrer les paramètres'}
            </Button>
          </CardContent>
        </Card>

        {/* Payment Config */}
        <Card>
          <CardContent className="p-5 space-y-4">
            <p className="text-sm font-semibold text-muted-foreground uppercase">Configuration Paiements</p>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">TMoney activé</p>
                <p className="text-xs text-muted-foreground">Visible pour les utilisateurs si activé</p>
              </div>
              <input type="checkbox" checked={form.tmoneyEnabled} onChange={e => sf('tmoneyEnabled', e.target.checked)} className="w-5 h-5 rounded" />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">Moov Money activé</p>
                <p className="text-xs text-muted-foreground">Visible pour les utilisateurs si activé</p>
              </div>
              <input type="checkbox" checked={form.moovMoneyEnabled} onChange={e => sf('moovMoneyEnabled', e.target.checked)} className="w-5 h-5 rounded" />
            </div>
            <Separator />
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">
              Ashtechpay fonctionne avec la clé serveur configurée dans Plesk. Ne saisissez pas de clé API sur cette page.
            </div>
            {[
              { key: 'moovMoneyNumber', label: 'Numéro Moov Money', ph: '9X XX XX XX' },
              { key: 'moovMoneyUssdCode', label: 'Code USSD Moov Money', ph: '*144#' },
              { key: 'withdrawCity', label: '🏙️ Ville du point de retrait', ph: 'Tsevie' },
              { key: 'withdrawStreet', label: '📍 Rue / Adresse du point de retrait', ph: 'Kpali24' },
            ].map(({ key, label, ph }) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input
                  placeholder={ph}
                  value={(form as any)[key]}
                  onChange={e => sf(key, e.target.value)}
                  type={key.includes('Key') || key.includes('Secret') ? 'password' : 'text'}
                />
              </div>
            ))}
            <Button className="w-full" onClick={handleSaveConfig} disabled={isUpdating}>
              {isUpdating ? 'Enregistrement…' : 'Enregistrer la configuration'}
            </Button>
          </CardContent>
        </Card>

        {/* VIP manuel */}
        <Card>
          <CardContent className="p-5 space-y-4">
            <p className="text-sm font-semibold text-muted-foreground uppercase">Accès VIP Manuel</p>
            <div className="space-y-1.5">
              <Label>ID Utilisateur</Label>
              <Input
                type="number"
                placeholder="ID de l'utilisateur"
                value={vipUserId}
                onChange={e => setVipUserId(e.target.value)}
              />
            </div>
            <Button className="w-full" onClick={handleConfirmVip} disabled={isConfirming}>
              {isConfirming ? 'Traitement…' : 'Accorder le statut VIP'}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

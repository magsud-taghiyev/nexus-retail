# Nexus Retail · Nümayiş ssenarisi

1. PowerShell-də `pnpm.cmd install --frozen-lockfile`, `pnpm.cmd build` və `pnpm.cmd start` əmrlərini icra edin. [Tətbiqi açın](http://127.0.0.1:4173).
2. **Administrator** rolunu seçin. **Azərbaycanca** interfeysdə idarəetmə panelinin cari satış cəminə baxın. Mağaza və tarix filtrlərini nümayiş etdirin.
3. Başlıqda **English** dilini seçin. **Products** bölməsində **New product** düyməsini basın. **Qumru No. 7** adlı ətir yaradın, bir kateqoriya seçin və unikal SKU yazın, məsələn `QR-DEMO-07`. Alış qiymətini 32.00, satış qiymətini 79.00 AZN təyin edin.
4. **Inventory → New movement** bölməsində **Nexus Atelier** mağazası üçün həmin məhsuldan 12 ədəd mədaxil edin. Səbəb sahəsinə `Demo opening batch` yazın.
5. **Customers → New customer** bölməsində uydurma müştəri yaradın, məsələn **Səma İşıq**. E-poçt tələb olunarsa, `sema@example.invalid` istifadə edin.
6. **Sales → New sale** bölməsində **Nexus Atelier** mağazasını, müştərini və yeni məhsulu seçin. Səbətə iki ədəd əlavə edin və nağd demo ödənişi ilə satışı tamamlayın. Qəbzdə yekun 158.00 AZN olmalıdır.
7. Anbar qalığının 12-dən 10-a düşdüyünü və paneldə gəlirin 158.00 AZN artdığını yoxlayın. Müştəri kartını açıb satışın alış tarixçəsində göründüyünü göstərin.
8. **Reports** bölməsində **Sales transactions** hesabatını seçin və CSV və ya XLSX ixrac edin. Sonra **Русский** dilinə keçin, görünüşü dəyişin və səhifəni yeniləyin. Satış, dil və görünüş seçimi saxlanmalıdır.

GitHub üçün ingilis dilində qısa təsvir:

> Nexus Retail is a multilingual retail operations demo with inventory, POS, CRM, and data-driven reporting for a fictional multi-store business.

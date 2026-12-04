# Nexus Retail · Portfolio layihəsi

Nexus Retail, Tagiyev Dev tərəfindən hazırlanmış pərakəndə satış idarəetmə tətbiqidir. Layihə ətir, aksesuar və ev məhsulları satan uydurma mağazalar şəbəkəsini modelləşdirir.

## Biznes problemi

Bir neçə mağazanın mal qalığı, satışları, alıcı tarixçəsi və xərcləri fərqli cədvəllərdə saxlananda rəqəmləri uzlaşdırmaq vaxt aparır. Satış və ya mal qəbulu gec qeydə alınarsa, sistemdə görünən qalıq faktiki miqdardan fərqlənə bilər.

## Həll

Vahid iş sahəsində məhsul kataloqu, mağaza üzrə ehtiyat, satış, müştəri tarixçəsi, satınalma, xərclər və tapşırıqlar idarə olunur. Satış tamamlananda çek, anbar çıxışı və audit qeydi eyni verilənlər bazası tranzaksiyasında saxlanılır. Satınalma qəbul ediləndə anbar qalığı artır. İcraçı panelində göstəricilər saxlanmış qeydlərdən hesablanır. Süzülmüş hesabatları CSV və XLSX formatlarında yükləmək mümkündür.

İnterfeys Azərbaycan, rus və ingilis dillərində təqdim olunur. Dil və görünüş seçimi brauzerdə saxlanılır. Məbləğlər verilənlər bazasında qəpiklə saxlanılır və interfeysdə AZN formatında göstərilir.

## Süni intellektlə hazırlanma prosesi

Texniki iş verilənlər bazası, biznes qaydaları, interfeys və yoxlama istiqamətləri üzrə bölüşdürüldü. Eyni əməliyyat müqaviləsinin istifadəsi interfeys və server hissələrinin birləşdirilməsinə imkan verdi. Satış, anbar qalığı və səlahiyyət qaydaları avtomatlaşdırılmış sınaqlarla yoxlanıldı. Portfolio şəkilləri işləyən tətbiqdən çəkildi.

## Nümayiş və məhdudiyyətlər

Nümunə verilənlər bazasında üç mağaza, 40 məhsul və 50 satış var. Demo skripti yeni məhsul yaratmağı, ehtiyat əlavə etməyi, satış aparmağı və hesabat ixracını göstərir. Yerli giriş forması əvvəlcədən hazırlanmış demo rollarından istifadə edir. Verilənlər SQLite faylında saxlanılır. Real ödəniş, çox təşkilatlı bulud infrastrukturu və hesabların inzibatçılıq panelindən yaradılması gələcək işlərə daxildir. Yoxlamaların nəticələri TEST_REPORT.md faylındadır.

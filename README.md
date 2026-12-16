# Biblioteka szkolna STiF

Lokalna aplikacja biblioteczna połączona z demonstracyjnym łańcuchem bloków STiFCoin. Katalog, wypożyczenia i zwroty zapisują się w podpisywanych blokach, a stan jest odtwarzany po restarcie. To nie jest publiczna ani rozproszona sieć blockchain.

## Uruchomienie przez administratora

1. Pobierz repozytorium jako ZIP albo sklonuj je.
2. Zainstaluj Node.js 22 lub nowszy. Nie trzeba instalować dodatkowych pakietów.
3. Windows: uruchom `START.bat`. Inny system: w katalogu projektu uruchom `node server.js` (albo `npm start`).
4. Skopiuj prywatny adres wypisany przez serwer do przeglądarki na tym samym komputerze. Nie otwieraj `index.html` bezpośrednio.
5. Zatrzymaj serwer przez Ctrl+C. Katalog `data/` przechowuje lokalną bazę i klucze demonstracyjne — nie publikuj ani nie wysyłaj tego katalogu.

Uruchamiaj jedną instancję na komputerze. Aplikacja domyślnie nasłuchuje tylko na `127.0.0.1`, więc inne komputery nie połączą się z nią przez sieć. GitHub Pages nie uruchomi serwera Node.js.

## Skaner Zebra DS22 / DS2208

Skaner musi działać jako klawiatura USB (USB HID Keyboard). W razie potrzeby wybierz ten tryb w konfiguracji skanera według jego instrukcji. Ustaw sufiks skanowania na Enter/CR, jeśli skaner go nie wysyła. Aplikacja przyjmuje drukowalne znaki ASCII (do 64 znaków), w tym identyfikatory z prefiksem symbologii.

- Przy przypisywaniu książki: zeskanuj kod; Enter przeniesie kursor do pola nazwy. Wpisz tytuł i zapisz.
- Przy wypożyczeniu i zwrocie: zeskanuj ucznia, Enter przejdzie do pola książki; zeskanuj książkę, Enter zapisze operację.
- Przy wyszukiwaniu ucznia: zeskanuj kod i naciśnij Enter.

Skaner wpisuje kod do aktywnego pola, dlatego przed pierwszym skanem kliknij odpowiednie pole. Po udanym wypożyczeniu i zwrocie kursor wraca do pola ucznia.

## Obsługa biblioteki

1. Wybierz, czy kod kreskowy oznacza ucznia czy książkę. Zeskanuj kod, dla książki podaj tytuł; nazwa ucznia jest opcjonalna.
2. Aby wypożyczyć, zeskanuj kod ucznia i książki. Zajętej książki nie da się wypożyczyć ponownie.
3. Aby zwrócić książkę, zeskanuj ucznia, który ją wypożyczył, oraz książkę. Zwrot innego ucznia jest odrzucany.
4. Zeskanowanie ucznia w wyszukiwarce pokaże jego aktualne wypożyczenia.

Operacje trafiają do kolejki i do podpisanego bloku najpóźniej po około minucie działania serwera. Nazwy i kody pojawiają się w historii lokalnego łańcucha.

## Testy i ograniczenia

- Testy: `node --test`.
- Bloki są wiązane SHA-256 i podpisywane lokalnymi kluczami Ed25519. Jeden proces w tej demonstracji symuluje walidatorów.
- Dane i klucze w `data/local.json` są przechowywane lokalnie; nie jest to zabezpieczona baza produkcyjna.
- Nie używaj wrażliwych danych uczniów, nie wystawiaj portu serwera do internetu i nie traktuj STIF jako prawdziwego aktywa.

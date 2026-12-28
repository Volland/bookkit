# leanpub-kit Specification

## Purpose

Prepares everything a Leanpub book page needs, from the book itself.

## Requirements

### Requirement: Book page texts

`book leanpub` SHALL write about-the-book, teaser, short blurbs, selling points, reader profile, author bio, FAQ, sample selection and table of contents into `leanpub/`. Text the author edited SHALL NOT be overwritten.

#### Scenario: Edited text kept

- **WHEN** the author changed the teaser and the command runs again
- **THEN** the teaser is unchanged and a new proposal is stored beside it

### Requirement: Honest selling points

Each selling point SHALL name the chapter, example or claim that backs it. Reader numbers, quotes, awards and results SHALL NOT be invented.

#### Scenario: Unbacked promise

- **WHEN** a selling point names a topic no chapter covers
- **THEN** the kit check fails and names it

### Requirement: Metadata

Title, subtitle, slug, categories, keywords, language, contributors and progress in percent SHALL come from the config and the stages, and SHALL agree across Leanpub, KDP, PDF and EPUB.

#### Scenario: Title differs

- **WHEN** the KDP file has an older subtitle
- **THEN** the kit check fails and shows both

### Requirement: Price plan

The kit SHALL hold a minimum and suggested price for each early-access step and for the complete book, bundle and coupon ideas and the KDP prices, each with its reason. It SHALL show the author's income per sale with the date of the royalty rates used. It SHALL check the Kindle price against the price band and the distance to the print price that the chosen royalty needs, and SHALL warn when another shop sells the ebook for less, because Amazon may match that price. It SHALL say so when the printing cost rests on an interior that is out of date.

#### Scenario: Price rises with progress

- **WHEN** the book goes from 40 to 100 percent
- **THEN** the plan shows the price of each step

#### Scenario: Outdated rates

- **WHEN** the royalty rates are older than a year
- **THEN** the plan warns that they need checking

#### Scenario: Kindle price too close to print

- **WHEN** the 70 percent royalty is chosen and the Kindle price is less than 20 percent below the print price
- **THEN** the plan fails and shows the highest Kindle price allowed

#### Scenario: Cheaper on Leanpub

- **WHEN** the Leanpub minimum price is below the Kindle price
- **THEN** the plan warns that Amazon may match it and shows the income at that price

#### Scenario: Interior changed since it was built

- **WHEN** the book changed after the last print build
- **THEN** the plan names the page count it used and how to build the interior again

### Requirement: Launch texts

The kit SHALL offer release notes for readers of the early-access edition and launch texts for the author's channels. The tool SHALL NOT post or send anything.

#### Scenario: New chapters released

- **WHEN** two chapters became final since the last release
- **THEN** the notes name both
